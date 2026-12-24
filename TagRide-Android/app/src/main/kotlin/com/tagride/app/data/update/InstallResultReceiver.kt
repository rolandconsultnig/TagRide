package com.tagride.app.data.update

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

sealed interface OtaInstallEvent {
    data object Success : OtaInstallEvent
    data object ConfirmationOpened : OtaInstallEvent
    data class Failed(val message: String) : OtaInstallEvent
}

/**
 * Receives callbacks from Android's system PackageInstaller session so self-updates
 * never depend on a live FileProvider stream when Android replaces the running app process
 * (fixes TECNO HiOS / Android 12-14 OTA installer crashes).
 */
class InstallResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent == null) return
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        val rawMessage = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE).orEmpty()

        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirmIntent: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_INTENT)
                }
                if (confirmIntent != null) {
                    confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    runCatching { context.startActivity(confirmIntent) }
                        .onSuccess { _events.tryEmit(OtaInstallEvent.ConfirmationOpened) }
                        .onFailure { err ->
                            _events.tryEmit(
                                OtaInstallEvent.Failed(
                                    err.message ?: "Could not open Android installer prompt.",
                                ),
                            )
                        }
                } else {
                    _events.tryEmit(OtaInstallEvent.Failed("Installer confirmation was unavailable."))
                }
            }
            PackageInstaller.STATUS_SUCCESS -> {
                _events.tryEmit(OtaInstallEvent.Success)
            }
            PackageInstaller.STATUS_FAILURE_ABORTED -> {
                _events.tryEmit(OtaInstallEvent.Failed("Update installation was cancelled."))
            }
            PackageInstaller.STATUS_FAILURE_CONFLICT -> {
                _events.tryEmit(
                    OtaInstallEvent.Failed(
                        "Signature conflict with installed version. Please uninstall the old version or use 'Open in Browser'.",
                    ),
                )
            }
            PackageInstaller.STATUS_FAILURE_STORAGE -> {
                _events.tryEmit(OtaInstallEvent.Failed("Not enough storage space to install this update."))
            }
            else -> {
                _events.tryEmit(
                    OtaInstallEvent.Failed(
                        rawMessage.ifBlank { "Installation failed (code $status). Try 'Open in Browser'." },
                    ),
                )
            }
        }
    }

    companion object {
        private val _events = MutableSharedFlow<OtaInstallEvent>(extraBufferCapacity = 8)
        val events: SharedFlow<OtaInstallEvent> = _events.asSharedFlow()
    }
}
