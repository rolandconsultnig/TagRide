package com.tagride.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tagride.app.data.remote.RideDto
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Success
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.readableWarning
import com.tagride.app.ui.theme.softSuccessContainer
import com.tagride.app.ui.theme.softWarningContainer
import com.tagride.app.util.formatCurrency
import com.tagride.app.util.formatRideDate
import com.tagride.app.viewmodel.DriverUiState
import kotlinx.coroutines.delay

/**
 * Dedicated Trip Requests Picker Board where drivers can browse ALL waiting
 * trip requests, compare pickup/drop-off/distance/fare/payment method, and
 * pick whichever trip they want to accept (keeping 100% of every fare).
 */
@Composable
fun DriverRequestsBoardTab(
    state: DriverUiState,
    onRefresh: () -> Unit,
    onGoOnline: () -> Unit,
    onAcceptRide: (RideDto) -> Unit,
    onSkipRide: (RideDto) -> Unit,
    onOpenActiveTrip: () -> Unit,
) {
    var sortMode by remember { mutableStateOf("newest") }

    // Auto-refresh every 5 seconds while viewing the Trip Requests Board
    LaunchedEffect(Unit) {
        onRefresh()
        while (true) {
            delay(5_000L)
            onRefresh()
        }
    }

    val displayedRides = remember(state.pendingRides, sortMode) {
        when (sortMode) {
            "highest_fare" -> state.pendingRides.sortedByDescending { it.fare }
            "shortest" -> state.pendingRides.sortedBy {
                if (it.distance > 0) it.distance else Int.MAX_VALUE
            }
            "pay_later" -> state.pendingRides.filter { it.paymentMethod == "pay_later" }
            else -> state.pendingRides
        }
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {
        item {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Trip Requests (${state.pendingRides.size})",
                        style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                    Text(
                        text = "Pick any trip you want · You keep 100% of every fare",
                        style = MaterialTheme.typography.bodySmall,
                        color = readableMuted(),
                    )
                }
                OutlinedButton(
                    onClick = onRefresh,
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Icon(
                        Icons.Filled.Refresh,
                        contentDescription = "Refresh requests",
                        tint = readableBrand(),
                        modifier = Modifier.size(16.dp),
                    )
                    Spacer(Modifier.width(4.dp))
                    Text("Refresh", fontSize = 12.sp, color = readableBrand(), fontWeight = FontWeight.Bold)
                }
            }
        }

        if (state.activeRide != null) {
            item {
                Surface(
                    color = softSuccessContainer(),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.padding(14.dp),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "You have an active trip in progress",
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                color = readableSuccess(),
                            )
                            Text(
                                text = "Finish your current trip before accepting another request.",
                                style = MaterialTheme.typography.bodySmall,
                                color = readableMuted(),
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        Button(
                            onClick = onOpenActiveTrip,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Success,
                                contentColor = Color.White,
                            ),
                            shape = RoundedCornerShape(10.dp),
                        ) {
                            Text("Open Trip", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        } else if (!state.isOnline) {
            item {
                Surface(
                    color = softWarningContainer(),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.padding(14.dp),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "You are currently Offline",
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                color = readableWarning(),
                            )
                            Text(
                                text = "You can preview waiting trips below. Go online to accept and pick up riders.",
                                style = MaterialTheme.typography.bodySmall,
                                color = readableMuted(),
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        Button(
                            onClick = onGoOnline,
                            enabled = !state.loading,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Success,
                                contentColor = Color.White,
                            ),
                            shape = RoundedCornerShape(10.dp),
                        ) {
                            Text("Go Online", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // Filter / Sort Chips
        item {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
            ) {
                listOf(
                    "newest" to "Newest (${state.pendingRides.size})",
                    "highest_fare" to "Highest Fare",
                    "shortest" to "Shortest Trip",
                    "pay_later" to "Pay Later",
                ).forEach { (key, label) ->
                    FilterChip(
                        selected = sortMode == key,
                        onClick = { sortMode = key },
                        label = { Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) },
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

        if (displayedRides.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.fillMaxWidth().padding(28.dp),
                    ) {
                        Icon(
                            Icons.Filled.LocationOn,
                            contentDescription = null,
                            tint = readableBrand(),
                            modifier = Modifier.size(40.dp),
                        )
                        Spacer(Modifier.height(10.dp))
                        Text(
                            text = if (sortMode == "pay_later") {
                                "No Pay-Later requests right now"
                            } else {
                                "No waiting trip requests right now"
                            },
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "New trip requests from riders appear here automatically every few seconds — no penalty for skipping any trip.",
                            style = MaterialTheme.typography.bodySmall,
                            color = readableMuted(),
                        )
                        Spacer(Modifier.height(14.dp))
                        Button(
                            onClick = onRefresh,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = BrandMaroon,
                                contentColor = Color.White,
                            ),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Text("Check for Requests", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        } else {
            items(displayedRides, key = { it.id }) { ride ->
                TripRequestBoardCard(
                    ride = ride,
                    isOnline = state.isOnline,
                    hasActiveRide = state.activeRide != null,
                    loading = state.loading,
                    onAccept = { onAcceptRide(ride) },
                    onSkip = { onSkipRide(ride) },
                    onGoOnlineFirst = onGoOnline,
                )
            }
        }
    }
}

@Composable
private fun TripRequestBoardCard(
    ride: RideDto,
    isOnline: Boolean,
    hasActiveRide: Boolean,
    loading: Boolean,
    onAccept: () -> Unit,
    onSkip: () -> Unit,
    onGoOnlineFirst: () -> Unit,
) {
    val distKm = if (ride.distance > 0) {
        String.format(java.util.Locale.US, "%.1f km", ride.distance / 1000.0)
    } else {
        null
    }
    val durMin = if (ride.duration > 0) {
        "${(ride.duration / 60).coerceAtLeast(1)} min"
    } else {
        null
    }
    val metaLine = listOfNotNull(distKm, durMin).joinToString(" · ")
    val riderName = ride.user?.fullname?.displayName?.ifBlank { "TagRide Rider" } ?: "TagRide Rider"
    val riderRating = ride.user?.rating ?: 5.0
    val isPayLater = ride.paymentMethod == "pay_later"

    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            // Top Row: Fare (You keep 100%) + Distance/Time + Payment badge
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column {
                    Text(
                        text = "YOU KEEP 100% · ₦0 COMMISSION",
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.ExtraBold),
                        color = readableSuccess(),
                    )
                    Text(
                        text = formatCurrency(ride.fare),
                        style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold),
                        color = readableBrand(),
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    Surface(
                        color = if (isPayLater) Color(0xFF065F46) else softSuccessContainer(),
                        shape = RoundedCornerShape(8.dp),
                    ) {
                        Text(
                            text = if (isPayLater) "PAY LATER · INSTANT PAY" else "CASH TRIP",
                            color = if (isPayLater) Color.White else readableSuccess(),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        )
                    }
                    if (metaLine.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = metaLine,
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = readableMuted(),
                        )
                    }
                }
            }

            Spacer(Modifier.height(10.dp))

            // Rider info & time requested
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        Icons.Filled.Person,
                        contentDescription = null,
                        tint = readableBrand(),
                        modifier = Modifier.size(16.dp),
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = "$riderName · ★ ${String.format(java.util.Locale.US, "%.1f", riderRating)}",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }
                if (!ride.createdAt.isNullOrBlank()) {
                    Text(
                        text = formatRideDate(ride.createdAt),
                        style = MaterialTheme.typography.labelSmall,
                        color = readableMuted(),
                    )
                }
            }

            Spacer(Modifier.height(10.dp))

            // Route Card: Pickup & Drop-off
            Surface(
                color = MaterialTheme.colorScheme.surfaceVariant,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.Top) {
                        Icon(
                            Icons.Filled.Place,
                            contentDescription = null,
                            tint = readableSuccess(),
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(Modifier.width(8.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "PICKUP",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = readableSuccess(),
                            )
                            Text(
                                text = ride.pickup,
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = MaterialTheme.colorScheme.onSurface,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                    Row(verticalAlignment = Alignment.Top) {
                        Icon(
                            Icons.Filled.LocationOn,
                            contentDescription = null,
                            tint = readableBrand(),
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(Modifier.width(8.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "DROP-OFF",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = readableBrand(),
                            )
                            Text(
                                text = ride.destination,
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = MaterialTheme.colorScheme.onSurface,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(12.dp))

            // Action Row: Skip + Pick / Accept Trip
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                OutlinedButton(
                    onClick = onSkip,
                    enabled = !loading,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(0.32f).height(48.dp),
                ) {
                    Text("Skip", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                }
                Button(
                    onClick = if (isOnline) onAccept else onGoOnlineFirst,
                    enabled = !loading && !hasActiveRide,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isOnline) Success else BrandMaroon,
                        contentColor = Color.White,
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(0.68f).height(48.dp),
                ) {
                    if (loading) {
                        CircularProgressIndicator(
                            color = Color.White,
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(18.dp),
                        )
                    } else {
                        Text(
                            text = if (isOnline) {
                                "Accept · Keep ${formatCurrency(ride.fare)}"
                            } else {
                                "Go Online to Accept"
                            },
                            color = Color.White,
                            fontWeight = FontWeight.ExtraBold,
                        )
                    }
                }
            }
        }
    }
}
