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
    data class ConfirmationRequired(val confirmIntent: Intent) : OtaInstallEvent
    data class Failed(val message: String, val shouldFallbackToActionView: Boolean = false) : OtaInstallEvent
}

/**
 * Receives callbacks from Android's system PackageInstaller session.
 * IMPORTANT for TECNO HiOS / Android 12-14: Never launch the confirmation Intent solely
 * from this BroadcastReceiver (Android 12+ Background Activity Launch restrictions block it).
 * Instead, forward the confirmation Intent to the foreground Activity via [events].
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
                    // Deliver directly to foreground Activity (AppUpdateDialog) to avoid BAL blocks
                    val delivered = _events.tryEmit(OtaInstallEvent.ConfirmationRequired(confirmIntent))
                    if (!delivered) {
                        confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        runCatching { context.startActivity(confirmIntent) }
                    }
                } else {
                    _events.tryEmit(
                        OtaInstallEvent.Failed(
                            "Installer confirmation was unavailable.",
                            shouldFallbackToActionView = true,
                        ),
                    )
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
                        "Signature conflict with installed version. Tap 'Install via Browser' or reinstall.",
                    ),
                )
            }
            PackageInstaller.STATUS_FAILURE_STORAGE -> {
                _events.tryEmit(OtaInstallEvent.Failed("Not enough storage space to install this update."))
            }
            else -> {
                _events.tryEmit(
                    OtaInstallEvent.Failed(
                        rawMessage.ifBlank { "Installer returned code $status. Trying direct installer…" },
                        shouldFallbackToActionView = true,
                    ),
                )
            }
        }
    }

    companion object {
        private val _events = MutableSharedFlow<OtaInstallEvent>(replay = 1, extraBufferCapacity = 8)
        val events: SharedFlow<OtaInstallEvent> = _events.asSharedFlow()

        fun clearReplay() {
            _events.resetReplayCache()
        }
    }
}
