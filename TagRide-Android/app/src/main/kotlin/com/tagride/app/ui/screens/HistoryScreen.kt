package com.tagride.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.ExitToApp
import androidx.compose.material.icons.filled.Place
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.tagride.app.data.remote.RideDto
import com.tagride.app.data.remote.UserDto
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.softBrandContainer
import com.tagride.app.util.formatCurrency
import com.tagride.app.util.formatRideDate
import com.tagride.app.viewmodel.HomeUiState

@Composable
fun HistoryScreen(
    state: HomeUiState,
    onBack: () -> Unit,
    onLogout: () -> Unit,
    onRebook: (RideDto) -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {
        AccountTopBar(
            title = "Your rides",
            onBack = onBack,
            actions = {
                IconButton(onClick = onLogout) {
                    Icon(
                        Icons.Filled.ExitToApp,
                        contentDescription = "Log out",
                        tint = MaterialTheme.colorScheme.onSurface,
                    )
                }
            },
        )

        LazyColumn(
            contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            item { ProfileCard(state.user) }

            item {
                Text(
                    "Ride history",
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.padding(top = 8.dp, bottom = 2.dp),
                )
            }

            if (state.history.isEmpty()) {
                item {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            "No rides yet. Book your first TagRide from the home screen.",
                            color = readableMuted(),
                            style = MaterialTheme.typography.bodyMedium,
                            modifier = Modifier.padding(16.dp),
                        )
                    }
                }
            } else {
                items(state.history, key = { it.id }) { ride ->
                    HistoryItem(
                        ride = ride,
                        canRebook = state.activeRide == null,
                        onRebook = { onRebook(ride) },
                    )
                }
            }
        }
    }
}

@Composable
private fun ProfileCard(user: UserDto?) {
    Surface(
        color = softBrandContainer(),
        contentColor = MaterialTheme.colorScheme.onSurface,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(16.dp)) {
            Text(
                user?.fullname?.displayName?.ifBlank { "TagRide rider" } ?: "TagRide rider",
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
            )
            Spacer(Modifier.height(4.dp))
            if (!user?.email.isNullOrBlank()) {
                Text(user!!.email, color = readableMuted(), style = MaterialTheme.typography.bodyMedium)
            }
            if (!user?.phone.isNullOrBlank()) {
                Text(user!!.phone, color = readableMuted(), style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

@Composable
private fun HistoryItem(
    ride: RideDto,
    canRebook: Boolean,
    onRebook: () -> Unit,
) {
    val statusColor = when (ride.status) {
        "completed" -> readableSuccess()
        "cancelled" -> readableDanger()
        else -> readableBrand()
    }

    Surface(
        color = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(12.dp),
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    color = statusColor.copy(alpha = 0.16f),
                    shape = RoundedCornerShape(20.dp),
                ) {
                    Text(
                        ride.status.replaceFirstChar { it.uppercase() },
                        color = statusColor,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp),
                    )
                }
                Spacer(Modifier.weight(1f))
                Text(
                    formatRideDate(ride.createdAt),
                    color = readableMuted(),
                    style = MaterialTheme.typography.bodyMedium,
                )
            }

            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier
                        .size(9.dp)
                        .background(readableSuccess(), CircleShape),
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    ride.pickup,
                    style = MaterialTheme.typography.bodyMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Spacer(Modifier.height(5.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Place, contentDescription = null, tint = readableDanger(), modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(8.dp))
                Text(
                    ride.destination,
                    style = MaterialTheme.typography.bodyMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    ride.vehicle.replaceFirstChar { it.uppercase() }.ifBlank { "Ride" },
                    color = readableMuted(),
                    style = MaterialTheme.typography.bodyMedium,
                )
                Spacer(Modifier.weight(1f))
                Text(
                    formatCurrency(ride.fare),
                    style = MaterialTheme.typography.titleMedium,
                    color = readableBrand(),
                )
            }
            if (
                canRebook &&
                ride.status in setOf("completed", "cancelled") &&
                ride.pickup.isNotBlank() &&
                ride.destination.isNotBlank()
            ) {
                Row(
                    horizontalArrangement = Arrangement.End,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    TextButton(onClick = onRebook) {
                        Text("Rebook trip")
                    }
                }
            }
        }
    }
}
