package com.tagride.app.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.tagride.app.data.update.AppUpdate
import com.tagride.app.data.update.AppUpdateManager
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
    val progress: Int? = null,
    val downloadedApk: File? = null,
    val error: String? = null,
)

class UpdateViewModel(application: Application) : AndroidViewModel(application) {
    private val manager = AppUpdateManager(application.applicationContext)
    private val mutableState = MutableStateFlow(UpdateUiState())
    val state: StateFlow<UpdateUiState> = mutableState.asStateFlow()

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
        if (!mutableState.value.downloading) {
            mutableState.update { it.copy(visible = false) }
        }
    }

    fun startUpdate() {
        val current = mutableState.value
        if (current.downloading) return
        val downloadedApk = current.downloadedApk
        if (downloadedApk != null) {
            install(downloadedApk)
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
                install(apk)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                mutableState.update {
                    it.copy(
                        downloading = false,
                        error = error.message ?: "The update could not be downloaded. Please try again.",
                    )
                }
            }
        }
    }

    private fun install(apk: File) {
        val installerOpened = manager.install(apk)
        mutableState.update {
            if (installerOpened) {
                it.copy(visible = false, error = null)
            } else {
                it.copy(
                    visible = true,
                    error = "Allow TagRide to install apps in Settings, return here, then tap Install update.",
                )
            }
        }
    }
}
