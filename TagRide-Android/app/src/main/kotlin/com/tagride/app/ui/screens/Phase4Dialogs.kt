package com.tagride.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Divider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tagride.app.data.remote.WalletDto
import com.tagride.app.util.formatCurrency
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Danger
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.softDangerContainer
import com.tagride.app.ui.theme.softSuccessContainer

@Composable
fun RatingDialog(
    targetName: String,
    onRate: (rating: Int, review: String) -> Unit,
    onDismiss: () -> Unit,
) {
    var rating by remember { mutableIntStateOf(5) }
    var review by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                text = "Rate your experience with $targetName",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            )
        },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = "How was your ride?",
                    style = MaterialTheme.typography.bodyMedium.copy(color = readableMuted()),
                )
                Spacer(Modifier.height(12.dp))

                Row(
                    horizontalArrangement = Arrangement.Center,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    for (star in 1..5) {
                        Icon(
                            imageVector = Icons.Filled.Star,
                            contentDescription = "Star $star",
                            tint = if (star <= rating) Color(0xFFFFB800) else Color.LightGray,
                            modifier = Modifier
                                .size(40.dp)
                                .clickable { rating = star }
                                .padding(4.dp),
                        )
                    }
                }

                Spacer(Modifier.height(16.dp))

                OutlinedTextField(
                    value = review,
                    onValueChange = { review = it },
                    label = { Text("Leave a comment (optional)") },
                    placeholder = { Text("Great driving, courteous...") },
                    colors = tagRideTextFieldColors(),
                    modifier = Modifier.fillMaxWidth(),
                    maxLines = 3,
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onRate(rating, review) },
                colors = ButtonDefaults.buttonColors(
                    containerColor = BrandMaroon,
                    contentColor = Color.White,
                ),
            ) {
                Text("Submit Rating", color = Color.White)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Skip", color = readableMuted())
            }
        },
    )
}

@Composable
fun SosConfirmDialog(
    onConfirmSos: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = {
            Icon(
                imageVector = Icons.Filled.Warning,
                contentDescription = "SOS Warning",
                tint = readableDanger(),
                modifier = Modifier.size(44.dp),
            )
        },
        title = {
            Text(
                text = "Emergency SOS Alert",
                style = MaterialTheme.typography.titleLarge.copy(
                    fontWeight = FontWeight.Bold,
                    color = readableDanger(),
                ),
            )
        },
        text = {
            Text(
                text = "TagRide will submit an SOS event to this ride's participants, but delivery cannot be confirmed. It will not contact emergency services automatically. If you need urgent help, call your local emergency number. Continue?",
                style = MaterialTheme.typography.bodyMedium,
            )
        },
        confirmButton = {
            Button(
                onClick = onConfirmSos,
                colors = ButtonDefaults.buttonColors(
                    containerColor = Danger,
                    contentColor = Color.White,
                ),
            ) {
                Text("TRIGGER SOS NOW", color = Color.White, fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            OutlinedButton(onClick = onDismiss) {
                Text("Cancel")
            }
        },
    )
}

@Composable
fun WalletDialog(
    wallet: WalletDto,
    onDismiss: () -> Unit,
) {
    val isDebt = wallet.balance < 0

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                text = "Driver Wallet & Daily Pass",
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
            )
        },
        text = {
            Column(modifier = Modifier.fillMaxWidth()) {
                Card(
                    colors = CardDefaults.cardColors(
                        containerColor = if (isDebt) softDangerContainer() else softSuccessContainer(),
                    ),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = "Current Balance",
                            style = MaterialTheme.typography.bodyMedium.copy(color = readableMuted()),
                        )
                        Text(
                            text = formatCurrency(wallet.balance),
                            style = MaterialTheme.typography.headlineMedium.copy(
                                fontWeight = FontWeight.Bold,
                                color = if (isDebt) readableDanger() else readableSuccess(),
                            ),
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Fixed Daily Pass: ₦6,000/day · Keep 100% of fares",
                            style = MaterialTheme.typography.labelSmall.copy(color = readableMuted()),
                        )
                    }
                }

                Spacer(Modifier.height(16.dp))
                Text(
                    text = "Top up via bank transfer or card to renew your Daily Pass seamlessly.",
                    style = MaterialTheme.typography.bodySmall.copy(color = readableMuted()),
                )

                if (wallet.transactions.isNotEmpty()) {
                    Spacer(Modifier.height(16.dp))
                    Text(
                        text = "Recent Transactions",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                    )
                    Spacer(Modifier.height(6.dp))
                    Column(
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(120.dp),
                    ) {
                        wallet.transactions.takeLast(4).reversed().forEach { tx ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(
                                    text = tx.description.ifBlank { tx.type },
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1,
                                    modifier = Modifier.weight(1f),
                                )
                                Text(
                                    text = formatCurrency(tx.amount),
                                    style = MaterialTheme.typography.bodySmall.copy(
                                        fontWeight = FontWeight.Bold,
                                        color = if (tx.amount >= 0) readableSuccess() else readableDanger(),
                                    ),
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) {
                Text("Close", color = readableBrand())
            }
        },
    )
}
