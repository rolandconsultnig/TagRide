package com.tagride.app.ui.components

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.tagride.app.viewmodel.UpdateViewModel

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

@Composable
fun AppUpdateDialog(viewModel: UpdateViewModel = viewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val activity = context.findActivity()
    val lifecycleOwner = LocalLifecycleOwner.current

    LaunchedEffect(Unit) { viewModel.checkForUpdates() }

    // Launch PackageInstaller confirmation from the FOREGROUND Activity (fixes TECNO HiOS / Android 12+ BAL blocks!)
    LaunchedEffect(state.pendingConfirmIntent) {
        if (state.pendingConfirmIntent != null) {
            viewModel.consumeConfirmIntent(activity)
        }
    }

    // Automatic foreground Activity ACTION_VIEW fallback if PackageInstaller session fails or stalls
    LaunchedEffect(state.pendingFallbackApk) {
        if (state.pendingFallbackApk != null) {
            viewModel.consumeFallbackApk(activity)
        }
    }

    // Auto-resume installation when user returns from "Allow from this source" Settings
    DisposableEffect(lifecycleOwner, activity) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                viewModel.onHostResumed(activity)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val update = state.update
    if (!state.visible || update == null) return

    val busy = state.downloading || state.installing

    AlertDialog(
        onDismissRequest = viewModel::dismiss,
        title = { Text("TagRide ${update.versionName} is available") },
        text = {
            Column {
                Text(
                    if (update.releaseNotes.isBlank()) {
                        "A newer version of TagRide is ready."
                    } else {
                        update.releaseNotes
                    },
                )
                Text(
                    "The APK is verified before installation. Android will ask you to confirm the update.",
                    modifier = Modifier.padding(top = 12.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
                if (state.downloading) {
                    if (state.progress == null) {
                        LinearProgressIndicator(
                            modifier = Modifier.fillMaxWidth().padding(top = 20.dp).height(4.dp),
                        )
                    } else {
                        LinearProgressIndicator(
                            progress = state.progress!! / 100f,
                            modifier = Modifier.fillMaxWidth().padding(top = 20.dp).height(4.dp),
                        )
                    }
                    Text(
                        state.progress?.let { "Downloading update… $it%" } ?: "Downloading update…",
                        modifier = Modifier.padding(top = 8.dp),
                        style = MaterialTheme.typography.bodySmall,
                    )
                } else if (state.installing) {
                    LinearProgressIndicator(
                        modifier = Modifier.fillMaxWidth().padding(top = 20.dp).height(4.dp),
                    )
                    Text(
                        "Opening Android installer…",
                        modifier = Modifier.padding(top = 8.dp),
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
                state.error?.let {
                    Text(
                        it,
                        modifier = Modifier.padding(top = 16.dp),
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
                if (!busy) {
                    Spacer(Modifier.height(6.dp))
                    TextButton(onClick = viewModel::openInBrowser) {
                        Text("Having trouble? Install via Browser")
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { viewModel.startUpdate(activity) }, enabled = !busy) {
                Text(
                    when {
                        state.downloading -> "Downloading…"
                        state.installing -> "Opening…"
                        state.downloadedApk != null && state.error == null -> "Install update"
                        state.error != null -> "Retry update"
                        else -> "Download update"
                    },
                )
            }
        },
        dismissButton = {
            if (!busy) {
                TextButton(onClick = viewModel::dismiss) { Text("Later") }
            }
        },
    )
}
