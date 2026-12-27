package com.tagride.app.viewmodel

import android.app.Activity
import android.app.Application
import android.content.Intent
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.tagride.app.data.update.AppUpdate
import com.tagride.app.data.update.AppUpdateManager
import com.tagride.app.data.update.InstallLaunchResult
import com.tagride.app.data.update.InstallResultReceiver
import com.tagride.app.data.update.OtaInstallEvent
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File

data class UpdateUiState(
    val update: AppUpdate? = null,
    val visible: Boolean = false,
    val downloading: Boolean = false,
    val installing: Boolean = false,
    val waitingForPermission: Boolean = false,
    val progress: Int? = null,
    val downloadedApk: File? = null,
    val pendingConfirmIntent: Intent? = null,
    val pendingFallbackApk: File? = null,
    val error: String? = null,
)

class UpdateViewModel(application: Application) : AndroidViewModel(application) {
    private val manager = AppUpdateManager(application.applicationContext)
    private val mutableState = MutableStateFlow(UpdateUiState())
    val state: StateFlow<UpdateUiState> = mutableState.asStateFlow()
    private var sessionWatchdogJob: Job? = null

    init {
        viewModelScope.launch {
            InstallResultReceiver.events.collect { event ->
                when (event) {
                    is OtaInstallEvent.ConfirmationRequired -> {
                        sessionWatchdogJob?.cancel()
                        InstallResultReceiver.clearReplay()
                        mutableState.update {
                            it.copy(
                                installing = false,
                                pendingConfirmIntent = event.confirmIntent,
                                error = null,
                            )
                        }
                    }
                    OtaInstallEvent.Success -> {
                        sessionWatchdogJob?.cancel()
                        InstallResultReceiver.clearReplay()
                        mutableState.update {
                            it.copy(
                                installing = false,
                                visible = false,
                                pendingConfirmIntent = null,
                                error = null,
                            )
                        }
                    }
                    is OtaInstallEvent.Failed -> {
                        sessionWatchdogJob?.cancel()
                        InstallResultReceiver.clearReplay()
                        val apk = mutableState.value.downloadedApk
                        if (event.shouldFallbackToActionView && apk != null && apk.exists()) {
                            mutableState.update {
                                it.copy(
                                    installing = false,
                                    pendingFallbackApk = apk,
                                    error = null,
                                )
                            }
                        } else {
                            mutableState.update {
                                it.copy(
                                    installing = false,
                                    visible = true,
                                    error = event.message,
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    fun checkForUpdates() {
        if (mutableState.value.update != null) return
        viewModelScope.launch {
            runCatching { manager.checkForUpdate() }
                .onSuccess { update ->
                    if (update != null) {
                        mutableState.update { it.copy(update = update, visible = true) }
                    }
                }
            // A failed background check must never block sign-in or an active trip.
        }
    }

    fun onHostResumed(activity: Activity?) {
        val current = mutableState.value
        if (current.waitingForPermission && manager.canInstallPackages()) {
            val apk = current.downloadedApk
            mutableState.update { it.copy(waitingForPermission = false, error = null) }
            if (apk != null && apk.exists()) {
                viewModelScope.launch { installSafely(apk, activity) }
            }
        }
    }

    fun consumeConfirmIntent(activity: Activity?) {
        val intent = mutableState.value.pendingConfirmIntent ?: return
        mutableState.update { it.copy(pendingConfirmIntent = null) }
        val launched = runCatching {
            if (activity != null && !activity.isFinishing && !activity.isDestroyed) {
                activity.startActivity(intent)
            } else {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                getApplication<Application>().startActivity(intent)
            }
            true
        }.getOrDefault(false)

        if (!launched) {
            val apk = mutableState.value.downloadedApk
            if (apk != null && apk.exists()) {
                triggerActionViewFallback(apk, activity)
            } else {
                mutableState.update {
                    it.copy(error = "Could not open installer dialog. Tap 'Install via Browser'.")
                }
            }
        }
    }

    fun consumeFallbackApk(activity: Activity?) {
        val apk = mutableState.value.pendingFallbackApk ?: return
        mutableState.update { it.copy(pendingFallbackApk = null) }
        triggerActionViewFallback(apk, activity)
    }

    private fun triggerActionViewFallback(apk: File, activity: Activity?) {
        val ok = manager.launchActionViewFallback(apk, activity)
        if (!ok) {
            mutableState.update {
                it.copy(
                    installing = false,
                    visible = true,
                    error = "Android installer could not start on this device. Tap 'Install via Browser' below.",
                )
            }
        }
    }

    fun dismiss() {
        if (!mutableState.value.downloading && !mutableState.value.installing) {
            mutableState.update { it.copy(visible = false) }
        }
    }

    fun openInBrowser() {
        val update = mutableState.value.update ?: return
        if (!manager.openDownloadInBrowser(update)) {
            mutableState.update { it.copy(error = "Could not open browser for download.") }
        }
    }

    fun startUpdate(activity: Activity? = null) {
        val current = mutableState.value
        if (current.downloading || current.installing) return
        val downloadedApk = current.downloadedApk
        if (downloadedApk != null && downloadedApk.exists() && current.error == null) {
            viewModelScope.launch { installSafely(downloadedApk, activity) }
            return
        }
        val update = current.update ?: return
        viewModelScope.launch {
            mutableState.update {
                it.copy(
                    downloading = true,
                    progress = null,
                    error = null,
                    visible = true,
                    downloadedApk = null,
                )
            }
            try {
                val apk = manager.download(update) { progress ->
                    mutableState.update { it.copy(progress = progress) }
                }
                mutableState.update {
                    it.copy(downloading = false, progress = 100, downloadedApk = apk)
                }
                installSafely(apk, activity)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Throwable) {
                mutableState.update {
                    it.copy(
                        downloading = false,
                        installing = false,
                        error = error.message ?: "The update could not be downloaded. Please try again.",
                    )
                }
            }
        }
    }

    private suspend fun installSafely(apk: File, activity: Activity?) {
        InstallResultReceiver.clearReplay()
        sessionWatchdogJob?.cancel()
        mutableState.update { it.copy(installing = true, waitingForPermission = false, error = null) }
        val result = runCatching { manager.install(apk, activity) }
            .getOrElse { err ->
                InstallLaunchResult.Failed(
                    err.message ?: "Installer could not start. Tap 'Install via Browser'.",
                )
            }
        when (result) {
            InstallLaunchResult.SessionCommitted -> {
                // Keep installing spinner briefly while awaiting STATUS_PENDING_USER_ACTION;
                // if TECNO HiOS drops/delays the broadcast, automatically fall back to ACTION_VIEW!
                sessionWatchdogJob = viewModelScope.launch {
                    delay(3_500L)
                    val cur = mutableState.value
                    if (cur.installing && cur.pendingConfirmIntent == null) {
                        mutableState.update {
                            it.copy(installing = false, pendingFallbackApk = apk)
                        }
                    }
                }
            }
            InstallLaunchResult.DirectIntentLaunched -> {
                mutableState.update { it.copy(installing = false, error = null) }
            }
            InstallLaunchResult.NeedsPermission -> {
                mutableState.update {
                    it.copy(
                        installing = false,
                        waitingForPermission = true,
                        visible = true,
                        error = "Turn on 'Allow from this source' in Settings, then press Back — installation will resume automatically.",
                    )
                }
            }
            is InstallLaunchResult.Failed -> {
                mutableState.update {
                    it.copy(
                        installing = false,
                        visible = true,
                        error = result.message,
                    )
                }
            }
        }
    }
}
