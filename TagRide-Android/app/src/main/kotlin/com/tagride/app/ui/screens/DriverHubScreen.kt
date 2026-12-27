package com.tagride.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.ExitToApp
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Success
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableInfo
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readablePurple
import com.tagride.app.ui.theme.readableSlate
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.readableTeal
import com.tagride.app.ui.theme.readableWarning
import com.tagride.app.ui.theme.softSuccessContainer
import com.tagride.app.util.formatCurrency
import com.tagride.app.viewmodel.DriverUiState

private val WORKING_AREAS = listOf(
    "Abuja (Central / Wuse)",
    "Abuja (Gwarinpa / Jabi)",
    "Lagos (Ikeja / Mainland)",
    "Lagos (VI / Lekki)",
    "Port Harcourt (GRA)",
    "Ibadan",
    "Kano",
)

/**
 * Tab 2: Daily Pass, Net Profit (Gross - ₦6,000 Pass = 100% Driver Profit),
 * Wallet Balance, Auto-Buy Pass Toggle, and 1-tap full Trip/Performance History.
 */
@Composable
fun DriverEarningsPassTab(
    state: DriverUiState,
    onActivateTrial: () -> Unit,
    onBuyDailyPass: () -> Unit,
    onPayDailyPassPaystack: () -> Unit,
    onTopUpWalletPaystack: (Int) -> Unit,
    onVerifyPaystack: () -> Unit,
    onToggleAutoBuy: (Boolean) -> Unit,
    onOpenWallet: () -> Unit,
    onOpenFullHistory: () -> Unit,
    onRefresh: () -> Unit,
) {
    val pass = state.dailyPass
    val passActive = pass?.status == "active"
    val priceNgn = pass?.priceNgn ?: 6000
    val e = pass?.earnings
    val walletBalance = state.driver?.wallet?.balance ?: (pass?.walletBalance?.toDouble() ?: 0.0)
    var selectedTopUpAmount by remember { mutableStateOf(priceNgn) }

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
                Column {
                    Text(
                        text = "Daily Pass & Net Profit",
                        style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                    )
                    Text(
                        text = "Pay ${formatCurrency(priceNgn)}/day · Keep 100% of every fare",
                        style = MaterialTheme.typography.bodySmall,
                        color = readableMuted(),
                    )
                }
                OutlinedButton(onClick = onRefresh, shape = RoundedCornerShape(12.dp)) {
                    Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Refresh", fontSize = 12.sp)
                }
            }
        }

        // 1. Daily Pass Status Card
        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(
                    containerColor = if (passActive) Color(0xFF064E3B) else BrandMaroon,
                ),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = if (passActive) "DAILY PASS ACTIVE" else "DAILY PASS NOT ACTIVE",
                            color = Color.White.copy(alpha = 0.85f),
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        )
                        Surface(
                            color = Color.White.copy(alpha = 0.2f),
                            shape = RoundedCornerShape(10.dp),
                        ) {
                            Text(
                                text = "0% Commission",
                                color = Color.White,
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = if (passActive) {
                            "You keep 100% of all fares today!"
                        } else {
                            "Activate ${formatCurrency(priceNgn)} pass to go online"
                        },
                        color = Color.White,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold),
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = if (passActive) {
                            val hrs = (pass?.activePass?.remainingMinutes ?: 0) / 60
                            val mins = (pass?.activePass?.remainingMinutes ?: 0) % 60
                            "${pass?.activePass?.expiresLabel ?: "24-hour pass"} (${hrs}h ${mins}m left · stops automatically after 24h)"
                        } else {
                            "Runs for exactly 24 hours from activation, then stops automatically. No deduction per trip."
                        },
                        color = Color.White.copy(alpha = 0.85f),
                        style = MaterialTheme.typography.bodySmall,
                    )
                    if (!passActive) {
                        Spacer(Modifier.height(14.dp))
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            if (pass?.freeTrialEligible == true) {
                                Button(
                                    onClick = onActivateTrial,
                                    enabled = !state.loading,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = Color.White,
                                        contentColor = Color(0xFF065F46),
                                    ),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text("1st Day Free", fontWeight = FontWeight.Bold)
                                }
                            }
                            Button(
                                onClick = onBuyDailyPass,
                                enabled = !state.loading,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Color.White,
                                    contentColor = BrandMaroon,
                                ),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("Wallet (${formatCurrency(priceNgn)})", fontWeight = FontWeight.Bold)
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Button(
                            onClick = onPayDailyPassPaystack,
                            enabled = !state.paystackLoading && !state.loading,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF00C3F7),
                                contentColor = Color(0xFF0B1F33),
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = if (state.paystackLoading) {
                                    "Opening Paystack…"
                                } else {
                                    "Pay ${formatCurrency(priceNgn)} via Paystack (Transfer · Card · USSD)"
                                },
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 12.sp,
                            )
                        }
                    }
                    if (!state.pendingPaystackRef.isNullOrBlank()) {
                        Spacer(Modifier.height(10.dp))
                        Button(
                            onClick = onVerifyPaystack,
                            enabled = !state.paystackLoading,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFFFDE68A),
                                contentColor = Color(0xFF78350F),
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = if (state.paystackLoading) {
                                    "Verifying Paystack payment…"
                                } else {
                                    "Completed Paystack checkout? Tap to Verify Now"
                                },
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 12.sp,
                            )
                        }
                    }
                }
            }
        }

        // 2. Today's Net Profit Breakdown (Gross - Pass = Net)
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "Today's Net Profit Breakdown",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    )
                    Spacer(Modifier.height(10.dp))
                    ProfitRow("Today's Gross Fares (${e?.todayTrips ?: 0} trips)", formatCurrency(e?.todayGross ?: 0))
                    ProfitRow("Less: Fixed Daily Pass Paid", "- ${formatCurrency(e?.todayPassPaid ?: 0)}", readableDanger())
                    Spacer(Modifier.height(6.dp))
                    Surface(
                        color = softSuccessContainer(),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        ) {
                            Text(
                                text = "Today's Net Profit (100% Yours)",
                                style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                color = readableSuccess(),
                            )
                            Text(
                                text = formatCurrency(e?.todayNetProfit ?: 0),
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold),
                                color = readableSuccess(),
                            )
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        MiniProfitMetric("Weekly Net", formatCurrency(e?.weeklyNetProfit ?: 0), Modifier.weight(1f))
                        MiniProfitMetric("Monthly Net", formatCurrency(e?.monthlyNetProfit ?: 0), Modifier.weight(1f))
                        MiniProfitMetric("Avg / Trip", formatCurrency(e?.avgPerTrip ?: 0), Modifier.weight(1f))
                    }
                }
            }
        }

        // 3. Wallet & Auto-Buy Daily Pass Card
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column {
                            Text("Wallet Balance", style = MaterialTheme.typography.labelMedium, color = readableMuted())
                            Text(
                                text = formatCurrency(walletBalance),
                                style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold),
                                color = readableBrand(),
                            )
                        }
                        Button(
                            onClick = onOpenWallet,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = BrandMaroon,
                                contentColor = Color.White,
                            ),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Text("Wallet Ledger", color = Color.White)
                        }
                    }
                    if (pass?.lowBalanceAlert == true) {
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Low balance: top up above ${formatCurrency(priceNgn)} to work seamlessly tomorrow.",
                            style = MaterialTheme.typography.bodySmall,
                            color = readableDanger(),
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                    Spacer(Modifier.height(12.dp))
                    Text(
                        text = "Top Up Wallet via Paystack (Bank Transfer · Card · USSD)",
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    Spacer(Modifier.height(6.dp))
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                    ) {
                        listOf(6000, 12000, 18000, 30000).forEach { amt ->
                            FilterChip(
                                selected = selectedTopUpAmount == amt,
                                onClick = { selectedTopUpAmount = amt },
                                label = { Text(formatCurrency(amt), fontSize = 12.sp, fontWeight = FontWeight.Bold) },
                                colors = FilterChipDefaults.filterChipColors(
                                    containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                    labelColor = MaterialTheme.colorScheme.onSurface,
                                    selectedContainerColor = Success,
                                    selectedLabelColor = Color.White,
                                ),
                            )
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = { onTopUpWalletPaystack(selectedTopUpAmount) },
                        enabled = !state.paystackLoading,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Success,
                            contentColor = Color.White,
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = if (state.paystackLoading) {
                                "Opening Paystack Checkout…"
                            } else {
                                "Top Up ${formatCurrency(selectedTopUpAmount)} with Paystack"
                            },
                            color = Color.White,
                            fontWeight = FontWeight.ExtraBold,
                        )
                    }
                    if (!state.pendingPaystackRef.isNullOrBlank()) {
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(
                            onClick = onVerifyPaystack,
                            enabled = !state.paystackLoading,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = "Verify Paystack Payment (${state.pendingPaystackRef})",
                                color = readableBrand(),
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp,
                            )
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Auto-buy Daily Pass from wallet",
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                            )
                            Text(
                                text = "Automatically renew when going online if balance ≥ ${formatCurrency(priceNgn)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = readableMuted(),
                            )
                        }
                        Switch(
                            checked = state.autoBuyDailyPass || (pass?.autoBuyDailyPass == true),
                            onCheckedChange = onToggleAutoBuy,
                            colors = SwitchDefaults.colors(checkedTrackColor = Success),
                        )
                    }
                }
            }
        }

        // 4. Full Trip History, Payments & Performance Button
        item {
            OutlinedButton(
                onClick = onOpenFullHistory,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().height(50.dp),
            ) {
                Icon(Icons.Filled.DateRange, contentDescription = null, tint = readableBrand())
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "View All Completed Trips, Payments & Ratings",
                    color = readableBrand(),
                    fontWeight = FontWeight.Bold,
                )
            }
        }
    }
}

/**
 * Tab 5: Complete Driver Command Hub — puts EVERY single TagRide Driver feature 1 tap away:
 * Service Mode (Ride/Bike/Haulage), Working Area, Destination Mode (Going Home),
 * Break Mode (15/30/60m), GHIX Car Parts, Weekly HMO & Car Insurance,
 * Documents & Verification, Trips/Earnings, Profile & Bank Payout, Support & SOS.
 */
@Composable
fun DriverToolsHubTab(
    state: DriverUiState,
    onUpdatePreferences: (
        serviceMode: String?,
        workingArea: String?,
        destinationMode: String?,
        autoBuyDailyPass: Boolean?,
        breakMinutes: Int?,
        clearBreak: Boolean,
    ) -> Unit,
    onOpenEarnings: () -> Unit,
    onOpenGhix: () -> Unit,
    onOpenWelfare: () -> Unit,
    onOpenVehicleCare: () -> Unit,
    onOpenHistory: () -> Unit,
    onOpenDocuments: () -> Unit,
    onOpenProfile: () -> Unit,
    onOpenSupport: () -> Unit,
    onOpenSos: () -> Unit,
    onLogout: () -> Unit,
) {
    var destinationInput by remember(state.destinationMode) { mutableStateOf(state.destinationMode) }
    var customArea by remember(state.workingArea) { mutableStateOf(state.workingArea) }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {
        item {
            Text(
                text = "Driver Command Hub",
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
            )
            Text(
                text = "All TagRide Driver tools, services, welfare & controls in one place.",
                style = MaterialTheme.typography.bodySmall,
                color = readableMuted(),
            )
        }

        // Quick 2-Column Feature Grid — EVERY feature visible immediately!
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    val vcStatus = state.vehicleCare?.serviceStatus
                    val vcSub = when {
                        vcStatus == "overdue" -> "Service Overdue!"
                        vcStatus == "due_soon" -> "Service Due Soon"
                        state.vehicleCare != null -> "${state.vehicleCare.currentOdometerKm.toInt()} km · ${state.vehicleCare.engineType.uppercase()}"
                        else -> "Engine Service & EV Tips"
                    }
                    HubTile(
                        title = "Mileage & Car Care",
                        subtitle = vcSub,
                        icon = Icons.Filled.Build,
                        accent = when (vcStatus) {
                            "overdue" -> readableDanger()
                            "due_soon" -> readableWarning()
                            else -> readableInfo()
                        },
                        onClick = onOpenVehicleCare,
                        modifier = Modifier.weight(1f),
                    )
                    HubTile(
                        title = "GHIX Car Parts",
                        subtitle = "1m 5% · 3m 10% · 6m 15%",
                        icon = Icons.Filled.Build,
                        accent = readableBrand(),
                        onClick = onOpenGhix,
                        modifier = Modifier.weight(1f),
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    HubTile(
                        title = "HMO & Insurance",
                        subtitle = "Weekly HMO · Car Cover",
                        icon = Icons.Filled.Favorite,
                        accent = readableSuccess(),
                        onClick = onOpenWelfare,
                        modifier = Modifier.weight(1f),
                    )
                    HubTile(
                        title = "Daily Pass & Profit",
                        subtitle = "₦6,000/day · Keep 100%",
                        icon = Icons.Filled.CheckCircle,
                        accent = readableInfo(),
                        onClick = onOpenEarnings,
                        modifier = Modifier.weight(1f),
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    HubTile(
                        title = "Trips & Ratings",
                        subtitle = "History & performance",
                        icon = Icons.Filled.DateRange,
                        accent = readablePurple(),
                        onClick = onOpenHistory,
                        modifier = Modifier.weight(1f),
                    )
                    HubTile(
                        title = "Documents & KYC",
                        subtitle = "NIN, Licence, Vehicle",
                        icon = Icons.Filled.Info,
                        accent = readableWarning(),
                        onClick = onOpenDocuments,
                        modifier = Modifier.weight(1f),
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    HubTile(
                        title = "Profile & Bank",
                        subtitle = "Vehicle & payout details",
                        icon = Icons.Filled.Person,
                        accent = readableTeal(),
                        onClick = onOpenProfile,
                        modifier = Modifier.weight(1f),
                    )
                    HubTile(
                        title = "Support & SOS",
                        subtitle = "Help desk · Emergency",
                        icon = Icons.Filled.Warning,
                        accent = readableDanger(),
                        onClick = onOpenSupport,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        // Service Mode Switcher: Ride / Bike Delivery / Haulage
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "Service Mode (One App, Three Incomes)",
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(
                            "ride" to "Car Ride",
                            "bike" to "Bike Delivery",
                            "haulage" to "Haulage",
                        ).forEach { (mode, label) ->
                            FilterChip(
                                selected = state.serviceMode == mode,
                                onClick = { onUpdatePreferences(mode, null, null, null, null, false) },
                                label = { Text(label, fontSize = 12.sp) },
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
            }
        }

        // Break Mode: Pause requests for 15 / 30 / 60 mins
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "Break Mode (Pause Trip Requests)",
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    )
                    Text(
                        text = if (!state.breakUntil.isNullOrBlank()) {
                            "On break — tap Resume when ready to take trips again."
                        } else {
                            "Take a quick rest without losing your Daily Pass."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = readableMuted(),
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        listOf(15, 30, 60).forEach { mins ->
                            OutlinedButton(
                                onClick = { onUpdatePreferences(null, null, null, null, mins, false) },
                                enabled = !state.preferencesSaving,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("${mins}m", fontWeight = FontWeight.Bold, color = readableBrand())
                            }
                        }
                        if (!state.breakUntil.isNullOrBlank()) {
                            Button(
                                onClick = { onUpdatePreferences(null, null, null, null, null, true) },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Success,
                                    contentColor = Color.White,
                                ),
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Text("Resume", color = Color.White)
                            }
                        }
                    }
                }
            }
        }

        // Destination Mode (Going Home) & Working Area
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "Destination Mode (Going Home) & Working Area",
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                    ) {
                        WORKING_AREAS.forEach { area ->
                            FilterChip(
                                selected = customArea.equals(area, ignoreCase = true),
                                onClick = {
                                    customArea = area
                                    onUpdatePreferences(null, area, null, null, null, false)
                                },
                                label = { Text(area, fontSize = 11.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                    labelColor = MaterialTheme.colorScheme.onSurface,
                                    selectedContainerColor = BrandMaroon,
                                    selectedLabelColor = Color.White,
                                ),
                            )
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = destinationInput,
                        onValueChange = { destinationInput = it },
                        label = { Text("Destination Mode (e.g. Gwarinpa / Lekki)") },
                        leadingIcon = { Icon(Icons.Filled.Place, contentDescription = null) },
                        singleLine = true,
                        colors = tagRideTextFieldColors(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = {
                                onUpdatePreferences(null, customArea, destinationInput.trim(), null, null, false)
                            },
                            enabled = !state.preferencesSaving,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = BrandMaroon,
                                contentColor = Color.White,
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            Text("Save Destination", color = Color.White)
                        }
                        if (destinationInput.isNotBlank()) {
                            OutlinedButton(
                                onClick = {
                                    destinationInput = ""
                                    onUpdatePreferences(null, null, "", null, null, false)
                                },
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Text("Clear")
                            }
                        }
                    }
                }
            }
        }

        // Sign Out
        item {
            OutlinedButton(
                onClick = onLogout,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().height(48.dp),
            ) {
                Icon(Icons.Filled.ExitToApp, contentDescription = null, tint = readableDanger())
                Spacer(Modifier.width(8.dp))
                Text("Sign Out", color = readableDanger(), fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
private fun ProfitRow(label: String, value: String, valueColor: Color = MaterialTheme.colorScheme.onSurface) {
    Row(
        horizontalArrangement = Arrangement.SpaceBetween,
        modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp),
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = readableMuted())
        Text(value, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold), color = valueColor)
    }
}

@Composable
private fun MiniProfitMetric(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        color = MaterialTheme.colorScheme.surfaceVariant,
        shape = RoundedCornerShape(12.dp),
        modifier = modifier,
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = readableMuted())
            Spacer(Modifier.height(2.dp))
            Text(
                value,
                style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.ExtraBold),
                color = MaterialTheme.colorScheme.onSurface,
            )
        }
    }
}

@Composable
private fun HubTile(
    title: String,
    subtitle: String,
    icon: ImageVector,
    accent: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = modifier.clickable { onClick() },
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .size(36.dp)
                    .background(accent.copy(alpha = 0.18f), RoundedCornerShape(10.dp)),
            ) {
                Icon(icon, contentDescription = null, tint = accent, modifier = Modifier.size(20.dp))
            }
            Spacer(Modifier.height(10.dp))
            Text(
                title,
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
            )
            Spacer(Modifier.height(2.dp))
            Text(subtitle, style = MaterialTheme.typography.labelSmall, color = readableMuted(), maxLines = 1)
        }
    }
}
