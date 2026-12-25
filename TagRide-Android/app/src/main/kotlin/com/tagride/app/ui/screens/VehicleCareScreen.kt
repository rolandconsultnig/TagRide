package com.tagride.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tagride.app.data.remote.MaintenanceItemDto
import com.tagride.app.data.remote.VehicleCareTipDto
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Danger
import com.tagride.app.ui.theme.Success
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.readableWarning
import com.tagride.app.util.formatCurrency
import com.tagride.app.util.formatRideDate
import com.tagride.app.viewmodel.DriverUiState
import java.util.Locale

@Composable
fun VehicleCareScreen(
    state: DriverUiState,
    onBack: () -> Unit,
    onRefresh: () -> Unit,
    onUpdateCare: (
        engineType: String?,
        currentOdometerKm: Double?,
        lastServiceOdometerKm: Double?,
        serviceIntervalKm: Int?,
    ) -> Unit,
    onLogService: (
        serviceType: String?,
        odometerKm: Double?,
        costNgn: Int,
        notes: String,
    ) -> Unit,
    onOpenGhix: () -> Unit,
    onClearError: () -> Unit,
    onClearMessage: () -> Unit,
) {
    val snackbarHostState = remember { SnackbarHostState() }
    var showOdometerDialog by remember { mutableStateOf(false) }
    var showServiceDialog by remember { mutableStateOf(false) }
    var tipsTab by remember { mutableStateOf("mine") } // "mine" or "electric"

    LaunchedEffect(Unit) { onRefresh() }
    LaunchedEffect(state.error) {
        state.error?.let {
            snackbarHostState.showSnackbar(it)
            onClearError()
        }
    }
    LaunchedEffect(state.message) {
        state.message?.let {
            snackbarHostState.showSnackbar(it)
            onClearMessage()
        }
    }

    val vc = state.vehicleCare
    val heroBg = when (vc?.serviceStatus) {
        "overdue" -> Color(0xFF991B1B)
        "due_soon" -> Color(0xFF92400E)
        else -> Color(0xFF065F46)
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 2.dp) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 10.dp),
                ) {
                    IconButton(onClick = onBack) {
                        Icon(
                            Icons.Filled.ArrowBack,
                            contentDescription = "Back",
                            tint = MaterialTheme.colorScheme.onSurface,
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Vehicle Mileage & Engine Care",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Text(
                            text = "Auto trip mileage, service advisor & EV / engine tips",
                            style = MaterialTheme.typography.bodySmall,
                            color = readableMuted(),
                        )
                    }
                    IconButton(onClick = onRefresh) {
                        Icon(
                            Icons.Filled.Refresh,
                            contentDescription = "Refresh",
                            tint = readableBrand(),
                        )
                    }
                }
            }
        },
    ) { innerPadding ->
        if (vc == null && state.vehicleCareLoading) {
            Column(
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
            ) {
                CircularProgressIndicator(color = readableBrand())
                Spacer(Modifier.height(10.dp))
                Text("Calculating your vehicle mileage…", color = readableMuted())
            }
        } else if (vc != null) {
            LazyColumn(
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
                    .background(MaterialTheme.colorScheme.background),
            ) {
                // 1. Service Status Hero Card
                item {
                    Card(
                        shape = RoundedCornerShape(22.dp),
                        colors = CardDefaults.cardColors(containerColor = heroBg),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(18.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Surface(
                                    color = Color.White.copy(alpha = 0.2f),
                                    shape = RoundedCornerShape(10.dp),
                                ) {
                                    Text(
                                        text = vc.engineLabel.uppercase(Locale.US),
                                        color = Color.White,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                    )
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        if (vc.serviceStatus == "healthy") Icons.Filled.CheckCircle else Icons.Filled.Warning,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(16.dp),
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    Text(
                                        text = when (vc.serviceStatus) {
                                            "overdue" -> "SERVICE OVERDUE"
                                            "due_soon" -> "SERVICE DUE SOON"
                                            else -> "GOOD SHAPE"
                                        },
                                        color = Color.White,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                    )
                                }
                            }

                            Spacer(Modifier.height(12.dp))
                            Text(
                                text = formatKm(vc.currentOdometerKm),
                                color = Color.White,
                                fontSize = 30.sp,
                                fontWeight = FontWeight.ExtraBold,
                            )
                            Text(
                                text = "Current Odometer · Next service at ${formatKm(vc.nextServiceAtKm)}",
                                color = Color.White.copy(alpha = 0.88f),
                                style = MaterialTheme.typography.bodySmall,
                            )

                            Spacer(Modifier.height(10.dp))
                            LinearProgressIndicator(
                                progress = (vc.serviceProgressPct.coerceIn(0, 100) / 100f),
                                color = Color.White,
                                trackColor = Color.White.copy(alpha = 0.25f),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(8.dp)
                                    .clip(RoundedCornerShape(50)),
                            )
                            Spacer(Modifier.height(6.dp))
                            Row(
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(
                                    text = "${formatKm(vc.kmSinceLastService)} driven since service",
                                    color = Color.White.copy(alpha = 0.9f),
                                    fontSize = 11.sp,
                                )
                                Text(
                                    text = if (vc.kmUntilNextService <= 0) {
                                        "Overdue by ${formatKm(-vc.kmUntilNextService)}"
                                    } else {
                                        "${formatKm(vc.kmUntilNextService)} left"
                                    },
                                    color = Color.White,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                )
                            }

                            Spacer(Modifier.height(10.dp))
                            Surface(
                                color = Color.Black.copy(alpha = 0.22f),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(
                                    text = vc.headlineAdvice,
                                    color = Color.White,
                                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                    modifier = Modifier.padding(10.dp),
                                )
                            }

                            Spacer(Modifier.height(12.dp))
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Button(
                                    onClick = { showServiceDialog = true },
                                    enabled = !state.vehicleCareLoading,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = Color.White,
                                        contentColor = heroBg,
                                    ),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text("Log Service Done", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                                }
                                OutlinedButton(
                                    onClick = { showOdometerDialog = true },
                                    enabled = !state.vehicleCareLoading,
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text("Set Odometer", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                }
                            }
                        }
                    }
                }

                // 2. Engine / Powertrain Selector (Petrol, Diesel, Hybrid, Electric EV)
                item {
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(
                                text = "Select Your Engine Type",
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                            Text(
                                text = vc.powertrainSummary,
                                style = MaterialTheme.typography.bodySmall,
                                color = readableMuted(),
                            )
                            Spacer(Modifier.height(10.dp))
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                            ) {
                                listOf(
                                    "petrol" to "Petrol (5,000 km)",
                                    "diesel" to "Diesel (5,000 km)",
                                    "hybrid" to "Hybrid (7,500 km)",
                                    "electric" to "Electric EV (15,000 km)",
                                ).forEach { (key, label) ->
                                    FilterChip(
                                        selected = vc.engineType == key,
                                        onClick = {
                                            if (vc.engineType != key) {
                                                onUpdateCare(key, null, null, null)
                                            }
                                        },
                                        label = { Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) },
                                        colors = FilterChipDefaults.filterChipColors(
                                            containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                            labelColor = MaterialTheme.colorScheme.onSurface,
                                            selectedContainerColor = if (key == "electric") Success else BrandMaroon,
                                            selectedLabelColor = Color.White,
                                        ),
                                    )
                                }
                            }
                        }
                    }
                }

                // 3. Automatic TagRide Trip Mileage Stats
                item {
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(
                                text = "Auto-Tracked TagRide Mileage",
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                            Text(
                                text = "Every completed trip automatically adds distance to your car odometer.",
                                style = MaterialTheme.typography.bodySmall,
                                color = readableMuted(),
                            )
                            Spacer(Modifier.height(10.dp))
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                MileageStatBox("Today", formatKm(vc.tripMileage.todayKm), Modifier.weight(1f))
                                MileageStatBox("7 Days", formatKm(vc.tripMileage.weeklyKm), Modifier.weight(1f))
                                MileageStatBox("30 Days", formatKm(vc.tripMileage.monthlyKm), Modifier.weight(1f))
                            }
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = "Total TagRide tracked: ${formatKm(vc.tripMileage.totalTrackedKm)} across ${vc.tripMileage.completedTripsCount} completed trips",
                                style = MaterialTheme.typography.labelMedium,
                                color = readableBrand(),
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }
                }

                // 4. Component-by-Component Service Schedule
                item {
                    Text(
                        text = if (vc.isElectric) {
                            "Electric Vehicle Maintenance Schedule"
                        } else {
                            "${vc.engineLabel} Service Schedule"
                        },
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                }

                items(vc.schedule, key = { it.id }) { item ->
                    MaintenanceScheduleCard(item = item)
                }

                // 5. Keep Your Car in Top Shape — Tips (Engine + Dedicated EV Tips)
                item {
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Tips to Keep Your Car in Top Shape",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                    Spacer(Modifier.height(6.dp))
                    if (!vc.isElectric) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = tipsTab == "mine",
                                onClick = { tipsTab = "mine" },
                                label = { Text("${vc.engineLabel} Tips", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                    labelColor = MaterialTheme.colorScheme.onSurface,
                                    selectedContainerColor = BrandMaroon,
                                    selectedLabelColor = Color.White,
                                ),
                            )
                            FilterChip(
                                selected = tipsTab == "electric",
                                onClick = { tipsTab = "electric" },
                                label = { Text("Electric Engine (EV) Tips", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                    labelColor = MaterialTheme.colorScheme.onSurface,
                                    selectedContainerColor = Success,
                                    selectedLabelColor = Color.White,
                                ),
                            )
                        }
                    }
                }

                val activeTips = if (vc.isElectric || tipsTab == "electric") {
                    vc.electricCareTips.ifEmpty { vc.careTips }
                } else {
                    vc.careTips
                }

                items(activeTips) { tip ->
                    CarCareTipCard(tip = tip, isElectricStyle = vc.isElectric || tipsTab == "electric")
                }

                // 6. GHIX Car Parts Shortcut
                item {
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(16.dp),
                        ) {
                            Icon(
                                Icons.Filled.Build,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.size(28.dp),
                            )
                            Spacer(Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Need parts for servicing?",
                                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                )
                                Text(
                                    text = "Get tires, brake pads, oil kits, or EV parts via GHIX and pay little by little.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                                )
                            }
                            Spacer(Modifier.width(8.dp))
                            Button(
                                onClick = onOpenGhix,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = BrandMaroon,
                                    contentColor = Color.White,
                                ),
                                shape = RoundedCornerShape(10.dp),
                            ) {
                                Text("GHIX", color = Color.White, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }

                // 7. Service History
                if (vc.serviceHistory.isNotEmpty()) {
                    item {
                        Text(
                            text = "Recent Service Log",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = MaterialTheme.colorScheme.onBackground,
                        )
                    }
                    items(vc.serviceHistory, key = { it.id }) { log ->
                        Card(
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.fillMaxWidth().padding(14.dp),
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = log.serviceType,
                                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                        color = MaterialTheme.colorScheme.onSurface,
                                    )
                                    Text(
                                        text = "At ${formatKm(log.odometerKm)} · ${log.servicedAt?.let { formatRideDate(it) } ?: ""}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = readableMuted(),
                                    )
                                    if (log.notes.isNotBlank()) {
                                        Text(
                                            text = log.notes,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurface,
                                        )
                                    }
                                }
                                if (log.costNgn > 0) {
                                    Text(
                                        text = formatCurrency(log.costNgn),
                                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                        color = readableBrand(),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showOdometerDialog && vc != null) {
        var odoInput by remember(vc.currentOdometerKm) { mutableStateOf(vc.currentOdometerKm.toInt().toString()) }
        var lastSvcInput by remember(vc.lastServiceOdometerKm) { mutableStateOf(vc.lastServiceOdometerKm.toInt().toString()) }
        var intervalInput by remember(vc.serviceIntervalKm) { mutableStateOf(vc.serviceIntervalKm.toString()) }

        AlertDialog(
            onDismissRequest = { showOdometerDialog = false },
            containerColor = MaterialTheme.colorScheme.surface,
            title = { Text("Update Odometer & Interval", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = odoInput,
                        onValueChange = { odoInput = it.filter { c -> c.isDigit() || c == '.' } },
                        label = { Text("Current Car Odometer (km)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        colors = tagRideTextFieldColors(),
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = lastSvcInput,
                        onValueChange = { lastSvcInput = it.filter { c -> c.isDigit() || c == '.' } },
                        label = { Text("Odometer at Last Service (km)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        colors = tagRideTextFieldColors(),
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = intervalInput,
                        onValueChange = { intervalInput = it.filter { c -> c.isDigit() } },
                        label = { Text("Service Interval (km)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        colors = tagRideTextFieldColors(),
                        singleLine = true,
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showOdometerDialog = false
                        onUpdateCare(
                            null,
                            odoInput.toDoubleOrNull(),
                            lastSvcInput.toDoubleOrNull(),
                            intervalInput.toIntOrNull(),
                        )
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = BrandMaroon, contentColor = Color.White),
                ) {
                    Text("Save", color = Color.White, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                OutlinedButton(onClick = { showOdometerDialog = false }) { Text("Cancel") }
            },
        )
    }

    if (showServiceDialog && vc != null) {
        var svcType by remember(vc.primaryServiceTitle) { mutableStateOf(vc.primaryServiceTitle) }
        var svcOdo by remember(vc.currentOdometerKm) { mutableStateOf(vc.currentOdometerKm.toInt().toString()) }
        var svcCost by remember { mutableStateOf("") }
        var svcNotes by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showServiceDialog = false },
            containerColor = MaterialTheme.colorScheme.surface,
            title = { Text("Log Completed Service", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = svcType,
                        onValueChange = { svcType = it },
                        label = { Text("Service Performed") },
                        colors = tagRideTextFieldColors(),
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = svcOdo,
                        onValueChange = { svcOdo = it.filter { c -> c.isDigit() || c == '.' } },
                        label = { Text("Odometer Reading (km)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        colors = tagRideTextFieldColors(),
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = svcCost,
                        onValueChange = { svcCost = it.filter { c -> c.isDigit() } },
                        label = { Text("Cost in ₦ (optional)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        colors = tagRideTextFieldColors(),
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = svcNotes,
                        onValueChange = { svcNotes = it },
                        label = { Text("Mechanic / Notes (optional)") },
                        colors = tagRideTextFieldColors(),
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showServiceDialog = false
                        onLogService(
                            svcType.trim().ifBlank { null },
                            svcOdo.toDoubleOrNull(),
                            svcCost.toIntOrNull() ?: 0,
                            svcNotes.trim(),
                        )
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Success, contentColor = Color.White),
                ) {
                    Text("Save & Reset Countdown", color = Color.White, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                OutlinedButton(onClick = { showServiceDialog = false }) { Text("Cancel") }
            },
        )
    }
}

@Composable
private fun MileageStatBox(label: String, value: String, modifier: Modifier = Modifier) {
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
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.ExtraBold),
                color = MaterialTheme.colorScheme.onSurface,
            )
        }
    }
}

@Composable
private fun MaintenanceScheduleCard(item: MaintenanceItemDto) {
    val barColor = when (item.status) {
        "overdue" -> Danger
        "due_soon" -> Color(0xFFD97706)
        else -> Success
    }
    val statusTextColor = when (item.status) {
        "overdue" -> readableDanger()
        "due_soon" -> readableWarning()
        else -> readableSuccess()
    }
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = item.title,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = if (item.remainingKm <= 0) {
                        "OVERDUE"
                    } else {
                        "${item.remainingKm} km left"
                    },
                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.ExtraBold),
                    color = statusTextColor,
                )
            }
            Spacer(Modifier.height(6.dp))
            LinearProgressIndicator(
                progress = (item.progressPct.coerceIn(0, 100) / 100f),
                color = barColor,
                trackColor = MaterialTheme.colorScheme.surfaceVariant,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(6.dp)
                    .clip(RoundedCornerShape(50)),
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Every ${item.intervalKm} km · ${item.note}",
                style = MaterialTheme.typography.bodySmall,
                color = readableMuted(),
            )
        }
    }
}

@Composable
private fun CarCareTipCard(tip: VehicleCareTipDto, isElectricStyle: Boolean) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            if (tip.category.isNotBlank()) {
                Surface(
                    color = (if (isElectricStyle) Success else BrandMaroon).copy(alpha = 0.14f),
                    shape = RoundedCornerShape(8.dp),
                ) {
                    Text(
                        text = tip.category.uppercase(Locale.US),
                        color = if (isElectricStyle) readableSuccess() else readableBrand(),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                    )
                }
                Spacer(Modifier.height(6.dp))
            }
            Text(
                text = tip.title,
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                color = MaterialTheme.colorScheme.onSurface,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = tip.detail,
                style = MaterialTheme.typography.bodySmall,
                color = readableMuted(),
            )
        }
    }
}

private fun formatKm(km: Double): String {
    return if (km >= 100.0) {
        String.format(Locale.US, "%,.0f km", km)
    } else {
        String.format(Locale.US, "%.1f km", km)
    }
}
