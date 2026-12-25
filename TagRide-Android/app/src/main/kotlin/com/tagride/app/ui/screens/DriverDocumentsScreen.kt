package com.tagride.app.ui.screens

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tagride.app.data.remote.DriverDocumentDto
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.viewmodel.AccountViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

private val DOCUMENT_TYPES = listOf(
    "license" to "Driver's license",
    "insurance" to "Vehicle insurance",
    "roadworthiness" to "Roadworthiness certificate",
    "profilePhoto" to "Profile photo",
)

/**
 * Document upload with per-document verification status, plus bank details
 * for payouts. Rejected documents show the reviewer's note.
 */
@Composable
fun DriverDocumentsScreen(
    viewModel: AccountViewModel,
    onBack: () -> Unit,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbarHostState = remember { SnackbarHostState() }
    var pendingUploadType by remember { mutableStateOf<String?>(null) }
    var encoding by remember { mutableStateOf(false) }

    val imagePicker = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent(),
    ) { uri: Uri? ->
        val type = pendingUploadType
        pendingUploadType = null
        if (uri == null || type == null) return@rememberLauncherForActivityResult
        encoding = true
        kotlinx.coroutines.MainScope().launch {
            val dataUrl = encodeImage(context, uri)
            encoding = false
            if (dataUrl == null) {
                snackbarHostState.showSnackbar("Could not read that image. Try another photo.")
            } else {
                viewModel.submitDocument(type, dataUrl)
            }
        }
    }

    LaunchedEffect(Unit) { viewModel.loadDocuments() }
    LaunchedEffect(state.error) {
        state.error?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearError()
        }
    }
    LaunchedEffect(state.message) {
        state.message?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearMessage()
        }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = { AccountTopBar(title = "Documents & bank", onBack = onBack) },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 20.dp),
        ) {
            OverallStatusBanner(state.documentStatus)
            Spacer(Modifier.height(16.dp))

            DOCUMENT_TYPES.forEach { (type, label) ->
                DocumentRow(
                    label = label,
                    document = state.documents[type],
                    uploading = encoding || state.loading,
                    onUpload = {
                        pendingUploadType = type
                        imagePicker.launch("image/*")
                    },
                )
                Spacer(Modifier.height(10.dp))
            }

            Spacer(Modifier.height(24.dp))
            BankDetailsSection(viewModel)
        }
    }
}

@Composable
private fun OverallStatusBanner(status: String) {
    val (text, color) = when (status) {
        "approved" -> "All documents approved" to readableSuccess()
        "rejected" -> "Some documents were rejected — please re-upload" to readableDanger()
        "pending_review" -> "Documents under review" to readableBrand()
        else -> "Upload your documents to get approved for trips" to readableMuted()
    }
    Card(colors = CardDefaults.cardColors(containerColor = color.copy(alpha = 0.16f))) {
        Text(
            text = text,
            color = color,
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
            modifier = Modifier.padding(12.dp),
        )
    }
}

@Composable
private fun DocumentRow(
    label: String,
    document: DriverDocumentDto?,
    uploading: Boolean,
    onUpload: () -> Unit,
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        tonalElevation = 1.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(label, style = MaterialTheme.typography.bodyLarge)
                    DocumentStatusText(document)
                }
                OutlinedButton(onClick = onUpload, enabled = !uploading) {
                    if (uploading) {
                        CircularProgressIndicator(
                            modifier = Modifier.height(16.dp).width(16.dp),
                            strokeWidth = 2.dp,
                        )
                    } else {
                        Text(if (document == null) "Upload" else "Re-upload")
                    }
                }
            }
            if (document?.status == "rejected" && !document.reviewNote.isNullOrBlank()) {
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "Review note: ${document.reviewNote}",
                    style = MaterialTheme.typography.bodySmall,
                    color = readableDanger(),
                )
            }
        }
    }
}

@Composable
private fun DocumentStatusText(document: DriverDocumentDto?) {
    val (text, color) = when (document?.status) {
        "approved" -> "Approved" to readableSuccess()
        "rejected" -> "Rejected" to readableDanger()
        "pending" -> "Pending review" to readableBrand()
        else -> "Not submitted" to readableMuted()
    }
    Text(text = text, style = MaterialTheme.typography.bodySmall, color = color)
}

@Composable
private fun BankDetailsSection(viewModel: AccountViewModel) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val saved = state.session?.driver?.bankDetails

    var bankName by remember(saved) { mutableStateOf(saved?.bankName.orEmpty()) }
    var accountNumber by remember(saved) { mutableStateOf(saved?.accountNumber.orEmpty()) }
    var accountName by remember(saved) { mutableStateOf(saved?.accountName.orEmpty()) }
    val tfColors = tagRideTextFieldColors()

    Text(
        "Bank details",
        style = MaterialTheme.typography.titleMedium.copy(
            fontWeight = FontWeight.Bold,
            color = readableBrand(),
        ),
    )
    Spacer(Modifier.height(4.dp))
    Text(
        "Used for earnings payouts. Make sure the account name matches your bank record.",
        style = MaterialTheme.typography.bodySmall,
        color = readableMuted(),
    )
    Spacer(Modifier.height(10.dp))
    OutlinedTextField(
        value = bankName,
        onValueChange = { bankName = it },
        label = { Text("Bank name") },
        singleLine = true,
        colors = tfColors,
        modifier = Modifier.fillMaxWidth(),
    )
    Spacer(Modifier.height(10.dp))
    OutlinedTextField(
        value = accountNumber,
        onValueChange = { accountNumber = it.filter(Char::isDigit).take(20) },
        label = { Text("Account number") },
        singleLine = true,
        colors = tfColors,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        modifier = Modifier.fillMaxWidth(),
    )
    Spacer(Modifier.height(10.dp))
    OutlinedTextField(
        value = accountName,
        onValueChange = { accountName = it },
        label = { Text("Account name") },
        singleLine = true,
        colors = tfColors,
        modifier = Modifier.fillMaxWidth(),
    )
    Spacer(Modifier.height(14.dp))
    PrimaryButton(
        label = "Save bank details",
        loading = state.loading,
        onClick = { viewModel.saveBankDetails(bankName, accountNumber, accountName) },
    )
}

/** Reads, downscales and JPEG-encodes a gallery image into a base64 data URL. */
private suspend fun encodeImage(context: Context, uri: Uri): String? =
    withContext(Dispatchers.IO) {
        runCatching {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use {
                BitmapFactory.decodeStream(it, null, bounds)
            }
            if (bounds.outWidth <= 0) return@runCatching null

            var sample = 1
            while (bounds.outWidth / sample > 1280 || bounds.outHeight / sample > 1280) {
                sample *= 2
            }
            val options = BitmapFactory.Options().apply { inSampleSize = sample }
            val bitmap = context.contentResolver.openInputStream(uri)?.use {
                BitmapFactory.decodeStream(it, null, options)
            } ?: return@runCatching null

            val output = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 80, output)
            val encoded = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
            "data:image/jpeg;base64,$encoded"
        }.getOrNull()
    }
