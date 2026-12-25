package com.tagride.app.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Place
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.tagride.app.data.remote.DeliveryDto
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.util.formatCurrency
import com.tagride.app.util.formatRideDate
import com.tagride.app.viewmodel.DeliveryUiState
import com.tagride.app.viewmodel.DeliveryViewModel

@Composable
fun ServiceSelector(selected: String, onSelect: (String) -> Unit) {
    Surface(
        color = MaterialTheme.colorScheme.surfaceVariant,
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(4.dp),
        ) {
            listOf("ride" to "Book a ride", "delivery" to "Send a package").forEach { (value, label) ->
                FilterChip(
                    selected = selected == value,
                    onClick = { onSelect(value) },
                    label = { Text(label, style = MaterialTheme.typography.labelLarge) },
                    shape = RoundedCornerShape(12.dp),
                    border = FilterChipDefaults.filterChipBorder(
                        borderColor = Color.Transparent,
                        selectedBorderColor = Color.Transparent,
                    ),
                    colors = FilterChipDefaults.filterChipColors(
                        containerColor = Color.Transparent,
                        selectedContainerColor = MaterialTheme.colorScheme.surface,
                        labelColor = MaterialTheme.colorScheme.onSurfaceVariant,
                        selectedLabelColor = MaterialTheme.colorScheme.primary,
                    ),
                    modifier = Modifier.weight(1f).height(48.dp),
                )
            }
        }
    }
}

@Composable
fun DeliveryBookingFields(
    state: DeliveryUiState,
    viewModel: DeliveryViewModel,
) {
    val tfColors = tagRideTextFieldColors()
    Column {
        Text("Send a package", style = MaterialTheme.typography.titleLarge)
        Text(
            "Small cargo by approved motorcycle couriers. Cash only.",
            color = readableMuted(),
            style = MaterialTheme.typography.bodyMedium,
        )
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            value = state.pickup,
            onValueChange = viewModel::onPickupChange,
            label = { Text("Pickup") },
            singleLine = true,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = state.destination,
            onValueChange = viewModel::onDestinationChange,
            label = { Text("Recipient destination") },
            singleLine = true,
            colors = tfColors,
            leadingIcon = {
                Icon(Icons.Filled.Place, contentDescription = null, tint = readableDanger())
            },
            modifier = Modifier.fillMaxWidth(),
        )
        if (state.suggestions.isNotEmpty()) {
            Surface(
                color = MaterialTheme.colorScheme.surfaceVariant,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column {
                    state.suggestions.take(4).forEach { suggestion ->
                        Text(
                            text = suggestion,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    viewModel.selectSuggestion(suggestion)
                                }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(4.dp))
        OutlinedTextField(
            value = state.recipientName,
            onValueChange = viewModel::onRecipientNameChange,
            label = { Text("Recipient name") },
            singleLine = true,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = state.recipientPhone,
            onValueChange = viewModel::onRecipientPhoneChange,
            label = { Text("Recipient phone") },
            singleLine = true,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(8.dp))
        Text("Parcel type", style = MaterialTheme.typography.titleSmall)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(
                selected = state.parcelCategory == "document",
                onClick = { viewModel.onParcelCategoryChange("document") },
                label = { Text("Document") },
                colors = FilterChipDefaults.filterChipColors(
                    containerColor = MaterialTheme.colorScheme.surfaceVariant,
                    labelColor = MaterialTheme.colorScheme.onSurface,
                    selectedContainerColor = BrandMaroon,
                    selectedLabelColor = Color.White,
                ),
            )
            FilterChip(
                selected = state.parcelCategory == "small_goods",
                onClick = { viewModel.onParcelCategoryChange("small_goods") },
                label = { Text("Small goods") },
                colors = FilterChipDefaults.filterChipColors(
                    containerColor = MaterialTheme.colorScheme.surfaceVariant,
                    labelColor = MaterialTheme.colorScheme.onSurface,
                    selectedContainerColor = BrandMaroon,
                    selectedLabelColor = Color.White,
                ),
            )
        }
        OutlinedTextField(
            value = state.weightKg,
            onValueChange = viewModel::onWeightChange,
            label = { Text("Parcel weight (kg)") },
            supportingText = { Text("Maximum 10 kg") },
            singleLine = true,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = state.parcelNotes,
            onValueChange = viewModel::onParcelNotesChange,
            label = { Text("Handling notes (optional)") },
            minLines = 1,
            maxLines = 3,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )

        Spacer(Modifier.height(8.dp))
        PrimaryButton(
            label = "Get delivery quote",
            loading = state.quoteLoading,
            enabled = state.emailVerified &&
                state.pickup.trim().length >= 3 &&
                state.destination.trim().length >= 3,
            onClick = viewModel::requestQuote,
        )
        state.quote?.let { quote ->
            Spacer(Modifier.height(10.dp))
            Surface(
                color = MaterialTheme.colorScheme.surfaceVariant,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(12.dp)) {
                    Text(
                        "Delivery estimate",
                        style = MaterialTheme.typography.titleSmall,
                    )
                    Text(
                        formatCurrency(quote.fare),
                        color = readableBrand(),
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                    )
                    Text("Cash payment. Final payment is not verified by the app.")
                    Spacer(Modifier.height(6.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = state.termsAccepted,
                            onCheckedChange = viewModel::setTermsAccepted,
                        )
                        Text(
                            quote.termsText,
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    PrimaryButton(
                        label = "Request courier",
                        loading = state.creating,
                        enabled = state.emailVerified &&
                            state.recipientName.trim().length >= 2 &&
                            state.recipientPhone.isNotBlank() &&
                            state.termsAccepted,
                        onClick = viewModel::requestDelivery,
                    )
                }
            }
        }
        if (!state.emailVerified) {
            Spacer(Modifier.height(6.dp))
            Text(
                "Verify your account before requesting a delivery.",
                color = readableDanger(),
                style = MaterialTheme.typography.bodySmall,
            )
        }

        if (state.history.isNotEmpty()) {
            Spacer(Modifier.height(16.dp))
            Text("Recent deliveries", style = MaterialTheme.typography.titleMedium)
            state.history.take(5).forEach { delivery ->
                DeliveryHistoryRow(delivery, onClick = { viewModel.openDelivery(delivery) })
            }
        }
    }
}

@Composable
fun DeliveryStatusPanel(
    state: DeliveryUiState,
    viewModel: DeliveryViewModel,
) {
    val delivery = state.currentDelivery ?: return
    val context = LocalContext.current
    val canCancel = delivery.status == "pending" || delivery.status == "accepted"
    Surface(
        shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp),
        shadowElevation = 16.dp,
        color = MaterialTheme.colorScheme.surface,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 16.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(deliveryStatusTitle(delivery.status), style = MaterialTheme.typography.titleLarge)
                    Text(deliveryStatusDescription(delivery.status), color = readableMuted())
                }
                if (state.refreshing) {
                    CircularProgressIndicator(
                        color = readableBrand(),
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(22.dp),
                    )
                } else {
                    TextButton(onClick = viewModel::refreshDeliveries) { Text("Refresh") }
                }
            }
            Spacer(Modifier.height(10.dp))
            DeliveryRoute(delivery.pickup, delivery.destination)
            Spacer(Modifier.height(8.dp))
            Text(
                "${delivery.parcel.category.replace('_', ' ')} • ${delivery.parcel.weightKg} kg",
                color = readableMuted(),
            )
            Text(
                formatCurrency(delivery.fare),
                color = readableBrand(),
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
            )

            val courier = delivery.courier
            if (courier != null) {
                Spacer(Modifier.height(10.dp))
                Surface(
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(12.dp),
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                courier.fullname.displayName.ifBlank { "Your courier" },
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Text(
                                listOf(courier.vehicle.color, courier.vehicle.number)
                                    .filter { it.isNotBlank() }
                                    .joinToString(" • ")
                                    .ifBlank { "Approved motorcycle courier" },
                                color = readableMuted(),
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                        if (courier.phone.isNotBlank()) {
                            androidx.compose.material3.IconButton(
                                onClick = {
                                    runCatching {
                                        context.startActivity(
                                            Intent(Intent.ACTION_DIAL, Uri.parse("tel:${courier.phone}")),
                                        )
                                    }
                                },
                            ) {
                                Icon(
                                    Icons.Filled.Phone,
                                    contentDescription = "Call courier",
                                    tint = readableBrand(),
                                )
                            }
                        }
                    }
                }
            }

            if (delivery.status == "accepted" && !delivery.pickupCode.isNullOrBlank()) {
                Spacer(Modifier.height(10.dp))
                DeliveryCodeCard(
                    title = "Pickup code",
                    code = delivery.pickupCode,
                    instructions = "Give this code to your courier when they collect the parcel.",
                )
            }
            if (delivery.status == "picked_up" && !delivery.handoffCode.isNullOrBlank()) {
                Spacer(Modifier.height(10.dp))
                DeliveryCodeCard(
                    title = "Recipient handoff code",
                    code = delivery.handoffCode,
                    instructions = "Share this code with the recipient. The courier needs it to confirm handoff.",
                )
            }
            if (delivery.status == "delivered") {
                Spacer(Modifier.height(8.dp))
                Text(
                    if (delivery.paymentStatus == "reported_cash") {
                        "Courier reported cash collection; payment is not independently verified."
                    } else {
                        "Delivery completed. Payment is not independently verified."
                    },
                    color = readableMuted(),
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            if (delivery.status == "failed") {
                Spacer(Modifier.height(8.dp))
                Text(
                    "This delivery is recorded for support resolution. No return or refund is automatic.",
                    color = readableDanger(),
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            state.refreshError?.let {
                Spacer(Modifier.height(6.dp))
                Text(it, color = readableDanger(), style = MaterialTheme.typography.bodySmall)
            }

            Spacer(Modifier.height(10.dp))
            if (delivery.status == "pending" && !state.retryingDispatch) {
                OutlinedButton(
                    onClick = viewModel::retryDispatch,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Search for couriers again")
                }
            } else if (state.retryingDispatch) {
                CircularProgressIndicator(
                    color = readableBrand(),
                    modifier = Modifier.align(Alignment.CenterHorizontally).size(24.dp),
                )
            }
            if (canCancel) {
                TextButton(
                    onClick = viewModel::cancelDelivery,
                    enabled = !state.cancelling,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (state.cancelling) {
                        CircularProgressIndicator(
                            color = readableDanger(),
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                        )
                    } else {
                        Text("Cancel delivery", color = readableDanger())
                    }
                }
            } else if (delivery.status in TERMINAL_DELIVERY_STATUSES) {
                PrimaryButton(label = "Done", loading = false, onClick = viewModel::dismissDelivery)
            }
        }
    }
}

@Composable
private fun DeliveryCodeCard(title: String, code: String, instructions: String) {
    Surface(color = BrandMaroon, shape = RoundedCornerShape(12.dp)) {
        Column(Modifier.fillMaxWidth().padding(12.dp)) {
            Text(title, color = Color.White, style = MaterialTheme.typography.titleSmall)
            Text(
                code,
                color = Color.White,
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
            )
            Text(instructions, color = Color.White, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun DeliveryRoute(pickup: String, destination: String) {
    Column {
        Row(verticalAlignment = Alignment.CenterVertically) {
            androidx.compose.foundation.layout.Box(
                Modifier.size(10.dp).background(readableSuccess(), CircleShape),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                pickup,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        Spacer(Modifier.height(4.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Place, contentDescription = null, tint = readableDanger(), modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text(
                destination,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun DeliveryHistoryRow(delivery: DeliveryDto, onClick: () -> Unit) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(vertical = 8.dp),
    ) {
        androidx.compose.foundation.layout.Box(
            Modifier.size(9.dp).background(readableSuccess(), CircleShape),
        )
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(
                delivery.destination,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.bodyMedium,
            )
            Text(
                "${deliveryStatusTitle(delivery.status)} • ${formatRideDate(delivery.createdAt)}",
                color = readableMuted(),
                style = MaterialTheme.typography.bodySmall,
            )
        }
        Text(formatCurrency(delivery.fare), color = readableBrand(), fontWeight = FontWeight.SemiBold)
    }
}

private fun deliveryStatusTitle(status: String): String = when (status) {
    "pending" -> "Searching for a courier"
    "accepted" -> "Courier assigned"
    "picked_up" -> "Parcel picked up"
    "delivered" -> "Delivered"
    "failed" -> "Needs support"
    "cancelled" -> "Cancelled"
    else -> status.replace('_', ' ').replaceFirstChar { it.uppercase() }
}

private fun deliveryStatusDescription(status: String): String = when (status) {
    "pending" -> "Waiting for an approved courier. No arrival time is confirmed."
    "accepted" -> "Meet your courier at the pickup point."
    "picked_up" -> "Your parcel is with the courier."
    "delivered" -> "Recipient handoff was confirmed with the code."
    "failed" -> "The delivery is recorded; support resolution is required."
    "cancelled" -> "This delivery is no longer active."
    else -> ""
}

private val TERMINAL_DELIVERY_STATUSES = setOf("delivered", "failed", "cancelled")
