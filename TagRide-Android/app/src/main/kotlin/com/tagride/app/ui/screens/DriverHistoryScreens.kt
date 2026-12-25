package com.tagride.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Place
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.tagride.app.data.remote.DriverDto
import com.tagride.app.data.remote.DriverStatsDto
import com.tagride.app.data.remote.RideDto
import com.tagride.app.data.remote.WalletTransactionDto
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.softBrandContainer
import com.tagride.app.util.formatCurrency
import com.tagride.app.util.formatRideDate
import com.tagride.app.util.parseIsoDate
import java.util.Calendar
import java.util.Date

/**
 * Driver "Trips & Earnings" screen: trip history, earnings summary computed
 * from completed rides, and the wallet payment ledger. All data comes from the
 * existing driver profile — no additional backend calls.
 */
@Composable
fun DriverHistoryScreen(
    driver: DriverDto?,
    stats: DriverStatsDto? = null,
    onBack: () -> Unit,
) {
    var tab by remember { mutableIntStateOf(0) }
    val rides = (driver?.rides ?: emptyList()).sortedByDescending { it.createdAt ?: "" }
    val transactions = driver?.wallet?.transactions ?: emptyList()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {
        AccountTopBar(title = "Trips & earnings", onBack = onBack)

        androidx.compose.material3.ScrollableTabRow(
            selectedTabIndex = tab,
            edgePadding = 16.dp,
            containerColor = MaterialTheme.colorScheme.surface,
            contentColor = MaterialTheme.colorScheme.secondary,
        ) {
            Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("Trips") })
            Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Earnings") })
            Tab(selected = tab == 2, onClick = { tab = 2 }, text = { Text("Payments") })
            Tab(selected = tab == 3, onClick = { tab = 3 }, text = { Text("Performance") })
        }

        when (tab) {
            0 -> TripsTab(rides)
            1 -> EarningsTab(rides)
            2 -> PaymentsTab(transactions)
            else -> PerformanceTab(stats)
        }
    }
}

@Composable
private fun PerformanceTab(stats: DriverStatsDto?) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.fillMaxSize(),
    ) {
        if (stats == null) {
            item { EmptyNote("Performance data is not available yet.") }
        } else {
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatCard(
                        "Acceptance rate",
                        stats.acceptanceRate?.let { "${(it * 100).toInt()}%" } ?: "—",
                        "${stats.offersAccepted}/${stats.offersReceived} offers",
                        Modifier.weight(1f),
                    )
                    StatCard(
                        "Completion rate",
                        stats.completionRate?.let { "${(it * 100).toInt()}%" } ?: "—",
                        "${stats.tripsCompleted} completed",
                        Modifier.weight(1f),
                    )
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatCard(
                        "Rating",
                        "★ ${String.format(java.util.Locale.US, "%.1f", stats.rating)}",
                        "${stats.ratingCount} ratings",
                        Modifier.weight(1f),
                    )
                    StatCard(
                        "Cancellations",
                        "${stats.tripsCancelled}",
                        "all time",
                        Modifier.weight(1f),
                    )
                }
            }
            item {
                Text(
                    "Acceptance and completion rates affect your eligibility for " +
                        "priority dispatch. Rates update after each trip.",
                    style = MaterialTheme.typography.bodySmall,
                    color = readableMuted(),
                )
            }
        }
    }
}

@Composable
private fun StatCard(label: String, value: String, subtitle: String, modifier: Modifier = Modifier) {
    Surface(
        color = softBrandContainer(),
        shape = RoundedCornerShape(12.dp),
        modifier = modifier,
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = readableMuted())
            Spacer(Modifier.height(4.dp))
            Text(
                value,
                style = MaterialTheme.typography.titleLarge.copy(
                    fontWeight = FontWeight.Bold,
                    color = readableBrand(),
                ),
            )
            Text(subtitle, style = MaterialTheme.typography.labelSmall, color = readableMuted())
        }
    }
}

@Composable
private fun TripsTab(rides: List<RideDto>) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.fillMaxSize(),
    ) {
        if (rides.isEmpty()) {
            item { EmptyNote("No trips yet. Go online to receive trip requests.") }
        } else {
            items(rides, key = { it.id }) { ride -> TripRow(ride) }
        }
    }
}

@Composable
private fun TripRow(ride: RideDto) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(12.dp),
        tonalElevation = 1.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = formatRideDate(ride.createdAt),
                    style = MaterialTheme.typography.labelMedium,
                    color = readableMuted(),
                    modifier = Modifier.weight(1f),
                )
                StatusPill(ride.status)
            }
            Spacer(Modifier.height(6.dp))
            RouteLine(ride.pickup, ride.destination)
            Spacer(Modifier.height(6.dp))
            Row {
                Text(
                    text = formatCurrency(ride.fare),
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    modifier = Modifier.weight(1f),
                )
                Text(
                    text = ride.paymentMethod.replaceFirstChar { it.uppercase() },
                    style = MaterialTheme.typography.bodySmall,
                    color = readableMuted(),
                )
            }
        }
    }
}

@Composable
private fun RouteLine(pickup: String, destination: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(
            Icons.Filled.Place,
            contentDescription = null,
            tint = readableBrand(),
            modifier = Modifier.height(16.dp),
        )
        Spacer(Modifier.width(6.dp))
        Text(
            text = "$pickup  →  $destination",
            style = MaterialTheme.typography.bodyMedium,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun StatusPill(status: String) {
    val (label, color) = when (status) {
        "completed" -> "Completed" to readableSuccess()
        "cancelled" -> "Cancelled" to readableDanger()
        "ongoing" -> "Ongoing" to readableBrand()
        "accepted" -> "Accepted" to readableBrand()
        else -> status.replaceFirstChar { it.uppercase() } to readableMuted()
    }
    Surface(color = color.copy(alpha = 0.16f), shape = RoundedCornerShape(8.dp)) {
        Text(
            text = label,
            color = color,
            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
        )
    }
}

@Composable
private fun EarningsTab(rides: List<RideDto>) {
    val completed = rides.filter { it.status == "completed" }
    val now = Date()
    val today = completedIn(completed) { daysBetween(it, now) == 0 }
    val week = completedIn(completed) { daysBetween(it, now) < 7 }
    val month = completedIn(completed) { daysBetween(it, now) < 30 }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.fillMaxSize(),
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                EarningsCard("Today", today, Modifier.weight(1f))
                EarningsCard("Last 7 days", week, Modifier.weight(1f))
                EarningsCard("Last 30 days", month, Modifier.weight(1f))
            }
        }
        item {
            Text(
                "Earnings are gross fares for completed trips. On TagRide you keep 100% of fares after your ₦6,000 Fixed Daily Pass.",
                style = MaterialTheme.typography.bodySmall,
                color = readableMuted(),
            )
        }
        if (completed.isEmpty()) {
            item { EmptyNote("No completed trips yet.") }
        } else {
            item {
                Text(
                    "Completed trips",
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.padding(top = 8.dp),
                )
            }
            items(completed, key = { it.id }) { ride ->
                Surface(
                    color = MaterialTheme.colorScheme.surface,
                    shape = RoundedCornerShape(12.dp),
                    tonalElevation = 1.dp,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(12.dp),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = formatRideDate(ride.createdAt),
                                style = MaterialTheme.typography.labelMedium,
                                color = readableMuted(),
                            )
                            Text(
                                text = ride.destination,
                                style = MaterialTheme.typography.bodyMedium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Text(
                            text = formatCurrency(ride.fare),
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                        )
                    }
                }
            }
        }
    }
}

private fun completedIn(rides: List<RideDto>, within: (Date) -> Boolean): Int =
    rides.filter { ride -> parseIsoDate(ride.createdAt)?.let(within) == true }
        .sumOf { it.fare }

private fun daysBetween(a: Date, b: Date): Int {
    val cal = Calendar.getInstance()
    fun dayOf(d: Date): Long {
        cal.time = d
        cal.set(Calendar.HOUR_OF_DAY, 0)
        cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 0)
        cal.set(Calendar.MILLISECOND, 0)
        return cal.timeInMillis / 86_400_000L
    }
    return (dayOf(b) - dayOf(a)).toInt()
}

@Composable
private fun EarningsCard(label: String, amount: Int, modifier: Modifier = Modifier) {
    Surface(
        color = softBrandContainer(),
        shape = RoundedCornerShape(12.dp),
        modifier = modifier,
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = readableMuted())
            Spacer(Modifier.height(4.dp))
            Text(
                text = formatCurrency(amount),
                style = MaterialTheme.typography.titleSmall.copy(
                    fontWeight = FontWeight.Bold,
                    color = readableBrand(),
                ),
            )
        }
    }
}

@Composable
private fun PaymentsTab(transactions: List<WalletTransactionDto>) {
    val sorted = transactions.sortedByDescending { it.timestamp ?: "" }
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.fillMaxSize(),
    ) {
        if (sorted.isEmpty()) {
            item { EmptyNote("No wallet transactions yet.") }
        } else {
            items(sorted.size) { index -> PaymentRow(sorted[index]) }
        }
    }
}

@Composable
private fun PaymentRow(tx: WalletTransactionDto) {
    val isCredit = tx.amount >= 0
    Surface(
        color = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(12.dp),
        tonalElevation = 1.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(12.dp),
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = tx.type.replaceFirstChar { it.uppercase() },
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                )
                if (tx.description.isNotBlank()) {
                    Text(
                        text = tx.description,
                        style = MaterialTheme.typography.bodySmall,
                        color = readableMuted(),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Text(
                    text = formatRideDate(tx.timestamp),
                    style = MaterialTheme.typography.labelSmall,
                    color = readableMuted(),
                )
            }
            Text(
                text = (if (isCredit) "+" else "") + formatCurrency(tx.amount),
                color = if (isCredit) readableSuccess() else readableDanger(),
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
            )
        }
    }
}

@Composable
private fun EmptyNote(text: String) {
    Surface(
        color = MaterialTheme.colorScheme.surfaceVariant,
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Text(
            text,
            color = readableMuted(),
            style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.padding(16.dp),
        )
    }
}
