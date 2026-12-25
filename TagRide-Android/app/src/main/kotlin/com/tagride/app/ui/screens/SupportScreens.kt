package com.tagride.app.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tagride.app.data.remote.SupportTicketDto
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.softBrandContainer
import com.tagride.app.util.formatRideDate
import com.tagride.app.viewmodel.SupportViewModel

private val CATEGORIES = listOf(
    "cancellation" to "Cancellation",
    "no_show" to "No-show",
    "lost_item" to "Lost item",
    "fare_dispute" to "Fare / payment",
    "account" to "Account",
    "safety" to "Safety",
    "incident" to "Incident",
    "other" to "Other",
)

private val SAFETY_TIPS = listOf(
    "Verify the driver, vehicle plate, and photo before getting in.",
    "Share your live trip with a trusted contact from the trip screen.",
    "Never share your ride OTP before you are inside the vehicle.",
    "Meet the courier in a public, well-lit place for parcel handoffs.",
    "Use the SOS button during a trip if you feel unsafe — it logs an incident and opens your phone dialer.",
)

/**
 * Support centre: safety tips, ticket submission and the rider's/driver's
 * ticket history with staff resolution notes.
 */
@Composable
fun SupportCentreScreen(
    viewModel: SupportViewModel,
    relatedRideId: String? = null,
    onBack: () -> Unit,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    var category by remember { mutableStateOf(if (relatedRideId != null) "incident" else "other") }
    var subject by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }

    LaunchedEffect(state.submitted) {
        if (state.submitted) {
            subject = ""
            message = ""
            viewModel.clearSubmitted()
        }
    }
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
        topBar = { AccountTopBar(title = "Support centre", onBack = onBack) },
    ) { innerPadding ->
        LazyColumn(
            contentPadding = androidx.compose.foundation.layout.PaddingValues(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            item {
                Text(
                    "Safety tips",
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontWeight = FontWeight.Bold,
                        color = readableBrand(),
                    ),
                )
                Spacer(Modifier.height(6.dp))
                Surface(
                    color = softBrandContainer(),
                    contentColor = MaterialTheme.colorScheme.onSurface,
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        SAFETY_TIPS.forEach { tip ->
                            Text(
                                "• $tip",
                                color = MaterialTheme.colorScheme.onSurface,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(vertical = 2.dp),
                            )
                        }
                    }
                }
            }

            item {
                Text(
                    "Contact support",
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontWeight = FontWeight.Bold,
                        color = readableBrand(),
                    ),
                )
            }

            item {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                ) {
                    CATEGORIES.forEach { (key, label) ->
                        FilterChip(
                            selected = category == key,
                            onClick = { category = key },
                            label = { Text(label, style = MaterialTheme.typography.labelMedium) },
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                labelColor = MaterialTheme.colorScheme.onSurface,
                                selectedContainerColor = BrandMaroon,
                                selectedLabelColor = Color.White,
                            ),
                        )
                    }
                }
            }

            item {
                OutlinedTextField(
                    value = subject,
                    onValueChange = { subject = it },
                    label = { Text("Subject") },
                    singleLine = true,
                    colors = tagRideTextFieldColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            item {
                OutlinedTextField(
                    value = message,
                    onValueChange = { message = it },
                    label = { Text("Describe what happened") },
                    minLines = 4,
                    colors = tagRideTextFieldColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            item {
                PrimaryButton(
                    label = "Submit request",
                    loading = state.submitting,
                    onClick = {
                        viewModel.submit(category, subject, message, relatedRideId)
                    },
                )
            }

            item {
                Text(
                    "Your requests",
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontWeight = FontWeight.Bold,
                        color = readableBrand(),
                    ),
                )
            }

            if (state.tickets.isEmpty() && !state.loading) {
                item {
                    Text(
                        "No support requests yet.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = readableMuted(),
                    )
                }
            } else {
                items(state.tickets, key = { it.id }) { ticket -> TicketRow(ticket) }
            }
        }
    }
}

@Composable
private fun TicketRow(ticket: SupportTicketDto) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        tonalElevation = 1.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row {
                Text(
                    ticket.subject,
                    style = MaterialTheme.typography.bodyLarge,
                    modifier = Modifier.weight(1f),
                )
                TicketStatusPill(ticket.status)
            }
            Text(
                formatRideDate(ticket.createdAt),
                style = MaterialTheme.typography.labelSmall,
                color = readableMuted(),
            )
            Spacer(Modifier.height(4.dp))
            Text(ticket.message, style = MaterialTheme.typography.bodyMedium)
            if (!ticket.resolutionNote.isNullOrBlank()) {
                Spacer(Modifier.height(6.dp))
                Text(
                    "Support: ${ticket.resolutionNote}",
                    style = MaterialTheme.typography.bodySmall,
                    color = readableSuccess(),
                )
            }
        }
    }
}

@Composable
private fun TicketStatusPill(status: String) {
    val (label, color) = when (status) {
        "resolved" -> "Resolved" to readableSuccess()
        "in_progress" -> "In progress" to readableBrand()
        else -> "Open" to readableMuted()
    }
    Surface(color = color.copy(alpha = 0.16f), shape = RoundedCornerShape(8.dp)) {
        Text(
            label,
            color = color,
            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
        )
    }
}
