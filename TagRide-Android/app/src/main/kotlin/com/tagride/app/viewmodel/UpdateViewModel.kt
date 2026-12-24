package com.tagride.app.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.tagride.app.data.update.AppUpdate
import com.tagride.app.data.update.AppUpdateManager
import com.tagride.app.data.update.InstallLaunchResult
import com.tagride.app.data.update.InstallResultReceiver
import com.tagride.app.data.update.OtaInstallEvent
import kotlinx.coroutines.CancellationException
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
    val progress: Int? = null,
    val downloadedApk: File? = null,
    val error: String? = null,
)

class UpdateViewModel(application: Application) : AndroidViewModel(application) {
    private val manager = AppUpdateManager(application.applicationContext)
    private val mutableState = MutableStateFlow(UpdateUiState())
    val state: StateFlow<UpdateUiState> = mutableState.asStateFlow()

    init {
        viewModelScope.launch {
            InstallResultReceiver.events.collect { event ->
                when (event) {
                    OtaInstallEvent.ConfirmationOpened -> {
                        mutableState.update { it.copy(installing = false, error = null) }
                    }
                    OtaInstallEvent.Success -> {
                        mutableState.update { it.copy(installing = false, visible = false, error = null) }
                    }
                    is OtaInstallEvent.Failed -> {
                        mutableState.update {
                            it.copy(installing = false, visible = true, error = event.message)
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

    fun dismiss() {
        if (!mutableState.value.downloading && !mutableState.value.installing) {
            mutableState.update { it.copy(visible = false) }
        }
    }

    fun openInBrowser() {
        val url = mutableState.value.update?.apkUrl ?: return
        if (!manager.openDownloadInBrowser(url)) {
            mutableState.update { it.copy(error = "Could not open browser for download.") }
        }
    }

    fun startUpdate() {
        val current = mutableState.value
        if (current.downloading || current.installing) return
        val downloadedApk = current.downloadedApk
        if (downloadedApk != null && downloadedApk.exists()) {
            viewModelScope.launch { installSafely(downloadedApk) }
            return
        }
        val update = current.update ?: return
        viewModelScope.launch {
            mutableState.update {
                it.copy(downloading = true, progress = null, error = null, visible = true)
            }
            try {
                val apk = manager.download(update) { progress ->
                    mutableState.update { it.copy(progress = progress) }
                }
                mutableState.update {
                    it.copy(downloading = false, progress = 100, downloadedApk = apk)
                }
                installSafely(apk)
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

    private suspend fun installSafely(apk: File) {
        mutableState.update { it.copy(installing = true, error = null) }
        val result = runCatching { manager.install(apk) }
            .getOrElse { err ->
                InstallLaunchResult.Failed(err.message ?: "Installer could not start. Tap 'Open in Browser'.")
            }
        mutableState.update {
            when (result) {
                InstallLaunchResult.Launched -> it.copy(installing = false, error = null)
                InstallLaunchResult.NeedsPermission -> it.copy(
                    installing = false,
                    visible = true,
                    error = "Allow TagRide to install apps in Settings, return here, then tap Install update.",
                )
                is InstallLaunchResult.Failed -> it.copy(
                    installing = false,
                    visible = true,
                    error = result.message,
                )
            }
        }
    }
}
