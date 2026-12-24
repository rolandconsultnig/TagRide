package com.tagride.app.data.update

import android.app.PendingIntent
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.google.gson.Gson
import com.tagride.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

data class AppUpdate(
    val versionCode: Int = 0,
    val versionName: String = "",
    val apkUrl: String = "",
    val sha256: String = "",
    val releaseNotes: String = "",
)

sealed interface InstallLaunchResult {
    data object Launched : InstallLaunchResult
    data object NeedsPermission : InstallLaunchResult
    data class Failed(val message: String) : InstallLaunchResult
}

class AppUpdateManager(private val context: Context) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()
    private val gson = Gson()

    suspend fun checkForUpdate(): AppUpdate? = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url(BuildConfig.UPDATE_MANIFEST_URL)
            .header("Accept", "application/json")
            .header("Cache-Control", "no-cache")
            .build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw IOException("Update check failed (${response.code})")
            val update = gson.fromJson(response.body?.string().orEmpty(), AppUpdate::class.java)
            validate(update)
            update.takeIf { it.versionCode > BuildConfig.VERSION_CODE }
        }
    }

    suspend fun download(
        update: AppUpdate,
        onProgress: (Int?) -> Unit,
    ): File = withContext(Dispatchers.IO) {
        validate(update)
        val request = Request.Builder()
            .url(update.apkUrl)
            .header("Cache-Control", "no-cache")
            .build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw IOException("Update download failed (${response.code})")
            val body = response.body ?: throw IOException("The update download was empty")
            val expectedBytes = body.contentLength()
            if (expectedBytes > MAX_APK_BYTES) throw IOException("The update is too large")

            val directory = File(context.filesDir, "updates").apply { mkdirs() }
            // Clean older cached APKs so storage doesn't fill up
            directory.listFiles()?.forEach { old ->
                if (old.name != "tagride-${update.versionCode}.apk") old.delete()
            }
            val temporary = File(directory, "download-${update.versionCode}.tmp")
            val destination = File(directory, "tagride-${update.versionCode}.apk")
            temporary.delete()
            val digest = MessageDigest.getInstance("SHA-256")

            try {
                body.byteStream().use { input ->
                    temporary.outputStream().buffered().use { output ->
                        val buffer = ByteArray(64 * 1024)
                        var downloaded = 0L
                        while (true) {
                            val count = input.read(buffer)
                            if (count < 0) break
                            downloaded += count
                            if (downloaded > MAX_APK_BYTES) throw IOException("The update is too large")
                            digest.update(buffer, 0, count)
                            output.write(buffer, 0, count)
                            onProgress(
                                if (expectedBytes > 0) {
                                    (downloaded * 100 / expectedBytes).toInt().coerceIn(0, 100)
                                } else {
                                    null
                                },
                            )
                        }
                    }
                }
                val actualHash = digest.digest().toHex()
                if (!actualHash.equals(update.sha256, ignoreCase = true)) {
                    throw IOException("The update failed its security check")
                }
                if (destination.exists() && !destination.delete()) {
                    throw IOException("Could not replace the previous update download")
                }
                if (!temporary.renameTo(destination)) {
                    temporary.copyTo(destination, overwrite = true)
                    temporary.delete()
                }
                validatePackage(destination, update)
                destination
            } catch (error: Throwable) {
                temporary.delete()
                destination.delete()
                throw error
            }
        }
    }

    /**
     * Stages the APK directly into Android's system PackageInstaller session so self-updating
     * never crashes on TECNO HiOS / Android 12-14 when Android terminates the old app process.
     */
    suspend fun install(apk: File): InstallLaunchResult = withContext(Dispatchers.IO) {
        if (!apk.exists() || apk.length() <= 0L) {
            return@withContext InstallLaunchResult.Failed("Downloaded APK is missing. Tap Retry download.")
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            val settings = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}"),
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            runCatching { context.startActivity(settings) }
            return@withContext InstallLaunchResult.NeedsPermission
        }

        // Primary path: Android PackageInstaller.Session (copies APK safely into system staging)
        val sessionAttempt = runCatching { installViaPackageInstallerSession(apk) }
        if (sessionAttempt.isSuccess) {
            return@withContext InstallLaunchResult.Launched
        }

        // Safe fallback: ACTION_VIEW with ClipData + explicit read permission
        val fallbackAttempt = runCatching { installViaActionView(apk) }
        if (fallbackAttempt.isSuccess) {
            return@withContext InstallLaunchResult.Launched
        }

        InstallLaunchResult.Failed(
            sessionAttempt.exceptionOrNull()?.message
                ?: fallbackAttempt.exceptionOrNull()?.message
                ?: "Could not start Android installer. Use 'Open in Browser' below.",
        )
    }

    fun openDownloadInBrowser(apkUrl: String): Boolean {
        return runCatching {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(apkUrl))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            true
        }.getOrDefault(false)
    }

    private fun installViaPackageInstallerSession(apk: File) {
        val installer = context.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(context.packageName)
            setSize(apk.length())
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
            }
        }
        val sessionId = installer.createSession(params)
        var committed = false
        val session = installer.openSession(sessionId)
        try {
            session.openWrite("tagride_update.apk", 0, apk.length()).use { out ->
                apk.inputStream().buffered().use { input ->
                    input.copyTo(out, 64 * 1024)
                }
                session.fsync(out)
            }

            val callbackIntent = Intent(context, InstallResultReceiver::class.java).apply {
                setPackage(context.packageName)
                action = "${context.packageName}.OTA_INSTALL_RESULT"
            }
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            } else {
                PendingIntent.FLAG_UPDATE_CURRENT
            }
            val pendingIntent = PendingIntent.getBroadcast(
                context,
                sessionId,
                callbackIntent,
                flags,
            )
            session.commit(pendingIntent.intentSender)
            committed = true
        } finally {
            if (!committed) {
                runCatching { session.abandon() }
            }
            runCatching { session.close() }
        }
    }

    private fun installViaActionView(apk: File) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", apk)
        val installer = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, APK_MIME_TYPE)
            clipData = ClipData.newRawUri("TagRide Update", uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(installer)
    }

    private fun validate(update: AppUpdate) {
        require(update.versionCode > 0) { "Invalid update version" }
        require(update.versionName.isNotBlank()) { "Missing update version name" }
        require(update.sha256.matches(Regex("^[0-9a-fA-F]{64}$"))) { "Invalid update checksum" }
        val url = update.apkUrl.toHttpUrlOrNull()
        require(url?.isHttps == true && url.host == "tagride.online") {
            "Updates must use the TagRide HTTPS download host"
        }
    }

    private fun validatePackage(apk: File, update: AppUpdate) {
        val info = context.packageManager.getPackageArchiveInfo(apk.absolutePath, 0)
            ?: throw IOException("The downloaded update is not a valid APK")
        if (info.packageName != context.packageName) {
            throw IOException("The downloaded update is for a different app")
        }
        val archiveVersion = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            info.longVersionCode
        } else {
            @Suppress("DEPRECATION")
            info.versionCode.toLong()
        }
        if (archiveVersion != update.versionCode.toLong()) {
            throw IOException("The downloaded update version does not match its manifest")
        }
    }

    private fun ByteArray.toHex(): String = joinToString("") { "%02x".format(it) }

    private companion object {
        const val APK_MIME_TYPE = "application/vnd.android.package-archive"
        const val MAX_APK_BYTES = 150L * 1024L * 1024L
    }
}
