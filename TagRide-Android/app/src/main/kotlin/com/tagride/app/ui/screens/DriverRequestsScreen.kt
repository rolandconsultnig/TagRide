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
 * Dedicated Trip Requests Board showing server-assigned closest-driver trips.
 * Price and destination are intentionally hidden before acceptance; rejecting a trip
 * immediately reassigns it to the next closest eligible driver.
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
    var filterMode by remember { mutableStateOf("all") }

    // Auto-refresh every 5 seconds while viewing the Trip Requests Board
    LaunchedEffect(Unit) {
        onRefresh()
        while (true) {
            delay(5_000L)
            onRefresh()
        }
    }

    val displayedRides = remember(state.pendingRides, filterMode) {
        when (filterMode) {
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
                        text = "Assigned Requests (${state.pendingRides.size})",
                        style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                    Text(
                        text = "Closest-driver auto-dispatch · Rejecting reassigns to the next closest driver",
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

        // Filter Chips
        item {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
            ) {
                listOf(
                    "all" to "Assigned to You (${state.pendingRides.size})",
                    "pay_later" to "Pay Later",
                ).forEach { (key, label) ->
                    FilterChip(
                        selected = filterMode == key,
                        onClick = { filterMode = key },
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
                            text = if (filterMode == "pay_later") {
                                "No Pay-Later requests assigned right now"
                            } else {
                                "No trip assigned to you right now"
                            },
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Stay online and keep GPS active. TagRide automatically assigns each trip to the closest available driver.",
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
    val pickupDistLabel = ride.pickupDistanceKm?.let {
        String.format(java.util.Locale.US, "%.1f km to pickup", it)
    } ?: "Closest driver match"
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
            // Top Row: Closest-Driver Match + Pickup Distance + Payment badge (NO price or destination)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "CLOSEST DRIVER MATCH · YOU KEEP 100%",
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.ExtraBold),
                        color = readableSuccess(),
                    )
                    Text(
                        text = pickupDistLabel,
                        style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.ExtraBold),
                        color = readableBrand(),
                    )
                }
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
            }

            if (ride.longPickupFeeApproved) {
                Spacer(Modifier.height(8.dp))
                Surface(
                    color = Color(0xFF065F46),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "+${formatCurrency(if (ride.longPickupFeeNgn > 0) ride.longPickupFeeNgn else 1000)} LONG-PICKUP BONUS APPROVED BY RIDER",
                        color = Color.White,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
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

            // Pickup-Only Card (destination & price are revealed only after accepting)
            Surface(
                color = MaterialTheme.colorScheme.surfaceVariant,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.Top,
                    modifier = Modifier.padding(12.dp),
                ) {
                    Icon(
                        Icons.Filled.Place,
                        contentDescription = null,
                        tint = readableSuccess(),
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "PICKUP LOCATION",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = readableSuccess(),
                        )
                        Text(
                            text = ride.pickup,
                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 3,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }

            Spacer(Modifier.height(12.dp))

            // Action Row: Reject (Reassigns immediately) + Accept Trip
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                OutlinedButton(
                    onClick = onSkip,
                    enabled = !loading,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(0.38f).height(48.dp),
                ) {
                    Text("Reject", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                }
                Button(
                    onClick = if (isOnline) onAccept else onGoOnlineFirst,
                    enabled = !loading && !hasActiveRide,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isOnline) Success else BrandMaroon,
                        contentColor = Color.White,
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(0.62f).height(48.dp),
                ) {
                    if (loading) {
                        CircularProgressIndicator(
                            color = Color.White,
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(18.dp),
                        )
                    } else {
                        Text(
                            text = if (isOnline) "Accept Trip" else "Go Online to Accept",
                            color = Color.White,
                            fontWeight = FontWeight.ExtraBold,
                        )
                    }
                }
            }
        }
    }
}
