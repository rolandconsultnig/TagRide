package com.tagride.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Danger
import com.tagride.app.ui.theme.Success
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.softSuccessContainer
import kotlinx.coroutines.delay

/**
 * Lets Rider or Driver choose between:
 *  1) Free In-App Internet Voice Call (zero airtime, private phone number)
 *  2) Normal GSM Network Call (opens device dialer using SIM airtime)
 */
@Composable
fun CallOptionsDialog(
    participantName: String,
    phoneNumber: String,
    onInAppCall: () -> Unit,
    onNetworkCall: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                text = "Call ${participantName.ifBlank { "Participant" }}",
                fontWeight = FontWeight.ExtraBold,
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Choose how you would like to call:",
                    style = MaterialTheme.typography.bodySmall,
                    color = readableMuted(),
                )

                // Option 1: In-App Voice Call (Free Internet Call)
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = softSuccessContainer(),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onInAppCall() },
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(14.dp),
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = Success,
                            modifier = Modifier.size(42.dp),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Filled.Call, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                            }
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "In-App Call (Free)",
                                fontWeight = FontWeight.ExtraBold,
                                color = readableSuccess(),
                                fontSize = 15.sp,
                            )
                            Text(
                                text = "Uses internet data · ₦0 airtime · Private number",
                                style = MaterialTheme.typography.bodySmall,
                                color = readableMuted(),
                            )
                        }
                    }
                }

                // Option 2: Normal GSM Network Call
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable(enabled = phoneNumber.isNotBlank()) { onNetworkCall() },
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(14.dp),
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = BrandMaroon,
                            modifier = Modifier.size(42.dp),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Filled.Phone, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                            }
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Normal Network Call",
                                fontWeight = FontWeight.ExtraBold,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontSize = 15.sp,
                            )
                            Text(
                                text = if (phoneNumber.isNotBlank()) {
                                    "Dial $phoneNumber via your phone network"
                                } else {
                                    "Phone number not available"
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = readableMuted(),
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {},
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel")
            }
        },
    )
}

/**
 * Full-screen/floating In-App Call UI for Incoming, Outgoing, and Connected voice sessions.
 */
@Composable
fun InAppCallOverlay(
    callStatus: String, // "incoming", "outgoing", "connected"
    peerName: String,
    phoneNumber: String,
    muted: Boolean,
    speakerOn: Boolean,
    onAnswer: () -> Unit,
    onDecline: () -> Unit,
    onEnd: () -> Unit,
    onToggleMute: () -> Unit,
    onToggleSpeaker: () -> Unit,
    onSwitchToNetworkCall: () -> Unit,
) {
    var elapsedSeconds by remember(callStatus) { mutableIntStateOf(0) }
    LaunchedEffect(callStatus) {
        if (callStatus == "connected") {
            while (true) {
                delay(1_000L)
                elapsedSeconds += 1
            }
        }
    }

    val timerText = String.format(
        java.util.Locale.US,
        "%02d:%02d",
        elapsedSeconds / 60,
        elapsedSeconds % 60,
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xF01C070B))
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Surface(
                color = if (callStatus == "connected") Success else Color(0xFFF59E0B),
                shape = RoundedCornerShape(50),
            ) {
                Text(
                    text = when (callStatus) {
                        "incoming" -> "INCOMING TAGRIDE IN-APP CALL"
                        "outgoing" -> "CALLING IN-APP (FREE)…"
                        else -> "TAGRIDE IN-APP CALL · $timerText"
                    },
                    color = Color.White,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.ExtraBold,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                )
            }

            Surface(
                shape = CircleShape,
                color = BrandMaroon,
                modifier = Modifier.size(96.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Filled.Call,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(44.dp),
                    )
                }
            }

            Text(
                text = peerName.ifBlank { "TagRide Participant" },
                color = Color.White,
                style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.ExtraBold),
            )
            Text(
                text = when (callStatus) {
                    "incoming" -> "Tap Answer to talk free inside TagRide"
                    "outgoing" -> "Ringing on their TagRide app…"
                    else -> if (muted) "Microphone muted" else "Connected · Encrypted voice"
                },
                color = Color(0xFFD6C7C9),
                style = MaterialTheme.typography.bodyMedium,
            )

            Spacer(Modifier.height(16.dp))

            if (callStatus == "incoming") {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Button(
                        onClick = onDecline,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Danger,
                            contentColor = Color.White,
                        ),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.weight(1f).height(58.dp),
                    ) {
                        Icon(Icons.Filled.Close, contentDescription = null, tint = Color.White)
                        Spacer(Modifier.width(6.dp))
                        Text("Decline", fontWeight = FontWeight.ExtraBold, color = Color.White)
                    }
                    Button(
                        onClick = onAnswer,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Success,
                            contentColor = Color.White,
                        ),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.weight(1f).height(58.dp),
                    ) {
                        Icon(Icons.Filled.Call, contentDescription = null, tint = Color.White)
                        Spacer(Modifier.width(6.dp))
                        Text("Answer", fontWeight = FontWeight.ExtraBold, color = Color.White)
                    }
                }
            } else {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    OutlinedButton(
                        onClick = onToggleMute,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f).height(50.dp),
                    ) {
                        Text(
                            text = if (muted) "Unmute" else "Mute",
                            color = if (muted) Color(0xFFFDE68A) else Color.White,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                    OutlinedButton(
                        onClick = onToggleSpeaker,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f).height(50.dp),
                    ) {
                        Text(
                            text = if (speakerOn) "Speaker: ON" else "Speaker: OFF",
                            color = if (speakerOn) Color(0xFF6EE7B7) else Color.White,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }

                Button(
                    onClick = onEnd,
                    colors = ButtonDefaults.buttonColors(containerColor = Danger),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth().height(56.dp),
                ) {
                    Icon(Icons.Filled.Close, contentDescription = null, tint = Color.White)
                    Spacer(Modifier.width(8.dp))
                    Text("End Call", color = Color.White, fontWeight = FontWeight.ExtraBold)
                }

                if (phoneNumber.isNotBlank()) {
                    TextButton(onClick = onSwitchToNetworkCall) {
                        Text(
                            text = "Switch to Normal Network Call ($phoneNumber)",
                            color = Color(0xFFFDE68A),
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }
    }
}
