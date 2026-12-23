package com.tagride.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Divider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import com.tagride.app.data.remote.RouteDetailsDto
import com.tagride.app.data.remote.RouteStepDto
import com.tagride.app.util.VoiceLanguage
import com.tagride.app.util.formatDurationMinutes
import com.tagride.app.util.formatStepDistance

private fun maneuverGlyph(step: RouteStepDto): String = when {
    step.maneuverType == "arrive" -> "★"
    step.maneuverType == "roundabout" || step.maneuverType == "rotary" -> "↻"
    step.modifier.contains("uturn") -> "↺"
    step.modifier.contains("sharp left") -> "↙"
    step.modifier.contains("sharp right") -> "↘"
    step.modifier.contains("slight left") -> "↖"
    step.modifier.contains("slight right") -> "↗"
    step.modifier.contains("left") -> "↰"
    step.modifier.contains("right") -> "↱"
    else -> "↑"
}

/**
 * Pronounced Google Maps / Waze-style turn-by-turn navigation & voice guidance HUD.
 * Displays the active maneuver, next street, ETA/distance, expandable step-by-step route
 * advice list, voice mute toggle, and 5-language Nigerian voice selector.
 */
@Composable
fun RouteGuidanceHud(
    route: RouteDetailsDto,
    currentStepIndex: Int,
    voiceEnabled: Boolean,
    voiceLanguage: VoiceLanguage,
    onStepChange: (Int) -> Unit,
    onSpeakCurrentStep: () -> Unit,
    onToggleVoice: () -> Unit,
    onCycleLanguage: () -> Unit,
    onLaunchExternalNav: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    var expanded by remember { mutableStateOf(false) }
    val steps = route.steps
    val safeIndex = currentStepIndex.coerceIn(0, (steps.size - 1).coerceAtLeast(0))
    val currentStep = steps.getOrNull(safeIndex)
    val nextStep = steps.getOrNull(safeIndex + 1)

    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF064E3B)), // Deep Navigation Emerald
        elevation = CardDefaults.cardElevation(defaultElevation = 10.dp),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            // Top Turn-by-Turn Row
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(52.dp)
                        .background(Color(0xFF047857), RoundedCornerShape(14.dp))
                        .clickable { onSpeakCurrentStep() },
                ) {
                    Text(
                        text = currentStep?.let { maneuverGlyph(it) } ?: "↑",
                        color = Color.White,
                        fontSize = 28.sp,
                        fontWeight = FontWeight.ExtraBold,
                    )
                }

                Spacer(Modifier.width(12.dp))

                Column(modifier = Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = currentStep?.let { formatStepDistance(it.distanceMeters) }
                                ?: formatStepDistance(route.distanceMeters),
                            color = Color(0xFFA7F3D0),
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold),
                        )
                        Spacer(Modifier.width(8.dp))
                        Surface(
                            color = Color.White.copy(alpha = 0.16f),
                            shape = RoundedCornerShape(8.dp),
                        ) {
                            Text(
                                text = "${formatDurationMinutes(route.durationSeconds)} · ${formatStepDistance(route.distanceMeters)}",
                                color = Color.White,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
                            )
                        }
                    }

                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = currentStep?.instruction ?: route.summary.ifBlank { "Follow highlighted route" },
                        color = Color.White,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                IconButton(onClick = { expanded = !expanded }) {
                    Icon(
                        imageVector = if (expanded) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown,
                        contentDescription = "Toggle route steps",
                        tint = Color.White,
                    )
                }
            }

            // Next step preview ("Then...")
            if (nextStep != null && !expanded) {
                Spacer(Modifier.height(6.dp))
                Surface(
                    color = Color.Black.copy(alpha = 0.22f),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                    ) {
                        Text(
                            text = "Then ${maneuverGlyph(nextStep)} ${nextStep.instruction}",
                            color = Color(0xFFD1FAE5),
                            fontSize = 12.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }

            Spacer(Modifier.height(8.dp))

            // Voice Controls + Step Paging + External Maps Strip
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                // Speak Route Advice Button
                Surface(
                    color = Color(0xFF10B981),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.clickable { onSpeakCurrentStep() },
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    ) {
                        Icon(
                            Icons.Filled.PlayArrow,
                            contentDescription = "Speak directions",
                            tint = Color.White,
                            modifier = Modifier.size(14.dp),
                        )
                        Spacer(Modifier.width(4.dp))
                        Text("Speak", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }

                // Voice Mute / Unmute Pill
                Surface(
                    color = if (voiceEnabled) Color.White.copy(alpha = 0.2f) else Color(0xFF991B1B),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.clickable { onToggleVoice() },
                ) {
                    Text(
                        text = if (voiceEnabled) "Voice ON" else "Muted",
                        color = Color.White,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 6.dp),
                    )
                }

                // Language Cycle Pill (EN / Pidgin / Yoruba / Hausa / Igbo)
                Surface(
                    color = Color(0xFFF59E0B),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.clickable { onCycleLanguage() },
                ) {
                    Text(
                        text = voiceLanguage.label,
                        color = Color(0xFF0F172A),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 6.dp),
                    )
                }

                Spacer(Modifier.weight(1f))

                // Prev / Next Step controls
                if (steps.size > 1) {
                    Surface(
                        color = Color.White.copy(alpha = 0.16f),
                        shape = CircleShape,
                        modifier = Modifier
                            .size(28.dp)
                            .clickable(enabled = safeIndex > 0) { onStepChange(safeIndex - 1) },
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Filled.ArrowBack,
                                contentDescription = "Previous step",
                                tint = if (safeIndex > 0) Color.White else Color.White.copy(alpha = 0.35f),
                                modifier = Modifier.size(16.dp),
                            )
                        }
                    }
                    Surface(
                        color = Color.White.copy(alpha = 0.16f),
                        shape = CircleShape,
                        modifier = Modifier
                            .size(28.dp)
                            .clickable(enabled = safeIndex < steps.lastIndex) { onStepChange(safeIndex + 1) },
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Filled.ArrowForward,
                                contentDescription = "Next step",
                                tint = if (safeIndex < steps.lastIndex) Color.White else Color.White.copy(alpha = 0.35f),
                                modifier = Modifier.size(16.dp),
                            )
                        }
                    }
                }

                if (onLaunchExternalNav != null) {
                    Surface(
                        color = Color(0xFF2563EB),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.clickable { onLaunchExternalNav() },
                    ) {
                        Text(
                            text = "Maps",
                            color = Color.White,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 6.dp),
                        )
                    }
                }
            }

            // Expandable Full Step-by-Step Route Advice Drawer
            if (expanded && steps.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                Divider(color = Color.White.copy(alpha = 0.2f))
                Spacer(Modifier.height(8.dp))
                Text(
                    text = route.summary.ifBlank { "Turn-by-turn route advice (${steps.size} steps)" },
                    color = Color(0xFFA7F3D0),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                Spacer(Modifier.height(6.dp))
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 190.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    steps.forEachIndexed { idx, step ->
                        val active = idx == safeIndex
                        Surface(
                            color = if (active) Color(0xFF047857) else Color.Black.copy(alpha = 0.18f),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    onStepChange(idx)
                                    onSpeakCurrentStep()
                                },
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                            ) {
                                Text(
                                    text = maneuverGlyph(step),
                                    color = Color.White,
                                    fontSize = 18.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.width(28.dp),
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = step.instruction,
                                        color = Color.White,
                                        fontSize = 12.sp,
                                        fontWeight = if (active) FontWeight.Bold else FontWeight.Normal,
                                    )
                                    Text(
                                        text = "${formatStepDistance(step.distanceMeters)} · ${formatDurationMinutes(step.durationSeconds)}",
                                        color = Color(0xFFA7F3D0),
                                        fontSize = 10.sp,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
