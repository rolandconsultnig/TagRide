package com.tagride.app.ui.components

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.tagride.app.viewmodel.UpdateViewModel

@Composable
fun AppUpdateDialog(viewModel: UpdateViewModel = viewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { viewModel.checkForUpdates() }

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
                        "Preparing Android installer…",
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
            }
        },
        confirmButton = {
            TextButton(onClick = viewModel::startUpdate, enabled = !busy) {
                Text(
                    when {
                        state.downloading -> "Downloading…"
                        state.installing -> "Preparing…"
                        state.downloadedApk != null -> "Install update"
                        state.error != null -> "Retry download"
                        else -> "Download update"
                    },
                )
            }
        },
        dismissButton = {
            if (!busy) {
                if (state.error != null) {
                    TextButton(onClick = viewModel::openInBrowser) { Text("Open in Browser") }
                } else {
                    TextButton(onClick = viewModel::dismiss) { Text("Later") }
                }
            }
        },
    )
}
