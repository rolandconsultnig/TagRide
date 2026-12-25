package com.tagride.app.ui.screens

import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tagride.app.data.remote.DriverWelfareOverviewDto
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Success
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.softBrandContainer
import com.tagride.app.ui.theme.softSuccessContainer
import com.tagride.app.util.formatCurrency
import com.tagride.app.viewmodel.DriverUiState

@Composable
fun DriverWelfareScreen(
    state: DriverUiState,
    onBack: () -> Unit,
    onRefresh: () -> Unit,
    onEnrollHmo: (tier: String, dependents: Int, names: String, hospital: String, autoDeduct: Boolean) -> Unit,
    onPayWeeklyHmo: (weeks: Int) -> Unit,
    onEnrollOrPayInsurance: (tier: String, frequency: String, plate: String, model: String, valueNgn: Int) -> Unit,
    onClearError: () -> Unit,
    onClearMessage: () -> Unit,
) {
    val snackbarHostState = remember { SnackbarHostState() }
    var selectedTab by remember { mutableIntStateOf(0) }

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

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            Surface(color = Color(0xFF064E3B), shadowElevation = 4.dp) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 8.dp, vertical = 10.dp),
                ) {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Filled.ArrowBack, contentDescription = "Back", tint = Color.White)
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "DRIVER WELFARE & PROTECTION",
                            color = Color(0xFFA7F3D0),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                        )
                        Text(
                            text = "Weekly HMO & Car Insurance",
                            color = Color.White,
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        )
                    }
                    IconButton(onClick = onRefresh) {
                        Icon(Icons.Filled.Refresh, contentDescription = "Refresh", tint = Color.White)
                    }
                }
            }
        },
    ) { innerPadding ->
        Column(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
            TabRow(
                selectedTabIndex = selectedTab,
                containerColor = MaterialTheme.colorScheme.surface,
                contentColor = readableBrand(),
            ) {
                Tab(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    text = { Text("Weekly HMO", fontWeight = FontWeight.Bold) },
                )
                Tab(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    text = { Text("Car Insurance", fontWeight = FontWeight.Bold) },
                )
            }

            val welfare = state.welfare
            if (state.welfareLoading && welfare == null) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = readableBrand())
                }
            } else if (selectedTab == 0) {
                WeeklyHmoTab(
                    welfare = welfare,
                    loading = state.welfareLoading,
                    onEnrollHmo = onEnrollHmo,
                    onPayWeeklyHmo = onPayWeeklyHmo,
                )
            } else {
                CarInsuranceTab(
                    welfare = welfare,
                    loading = state.welfareLoading,
                    onEnrollOrPayInsurance = onEnrollOrPayInsurance,
                )
            }
        }
    }
}

@Composable
private fun WeeklyHmoTab(
    welfare: DriverWelfareOverviewDto?,
    loading: Boolean,
    onEnrollHmo: (tier: String, dependents: Int, names: String, hospital: String, autoDeduct: Boolean) -> Unit,
    onPayWeeklyHmo: (weeks: Int) -> Unit,
) {
    val active = welfare?.hmoEnrollment
    var selectedTier by remember(active?.planTier) { mutableStateOf(active?.planTier ?: "silver") }
    var dependentsText by remember(active?.dependentsNames) { mutableStateOf(active?.dependentsNames.orEmpty()) }
    var hospital by remember(active?.preferredHospital) { mutableStateOf(active?.preferredHospital.orEmpty()) }
    var autoDeduct by remember(active?.autoDeduct) { mutableStateOf(active?.autoDeduct == true) }

    val plans = welfare?.hmoPlans.orEmpty()
    val chosenPlan = plans.firstOrNull { it.tier == selectedTier }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (active != null) {
            Surface(
                color = Color(0xFF065F46),
                shape = RoundedCornerShape(18.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("ACTIVE HMO COVER · ${active.policyNumber}", color = Color(0xFFA7F3D0), fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                    Text(active.planName, color = Color.White, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold))
                    Text(
                        "${formatCurrency(active.weeklyAmountNgn)}/week · ${active.weeksPaid} week(s) paid · Total ${formatCurrency(active.totalContributedNgn)}",
                        color = Color(0xFFECFDF5),
                        fontSize = 12.sp,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text("Pay Weekly Contribution:", color = Color(0xFFFDE68A), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        listOf(1, 2, 4).forEach { wks ->
                            Button(
                                onClick = { onPayWeeklyHmo(wks) },
                                enabled = !loading,
                                colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF065F46)),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("${wks}wk", fontWeight = FontWeight.ExtraBold)
                            }
                        }
                    }
                }
            }
        }

        val tfColors = tagRideTextFieldColors()
        Text("Choose Your Weekly HMO Category", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
        plans.forEach { plan ->
            val selected = selectedTier == plan.tier
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(
                    containerColor = if (selected) softBrandContainer() else MaterialTheme.colorScheme.surface,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(
                        width = if (selected) 2.dp else 1.dp,
                        color = if (selected) readableBrand() else MaterialTheme.colorScheme.outline.copy(alpha = 0.4f),
                        shape = RoundedCornerShape(16.dp),
                    )
                    .clickable { selectedTier = plan.tier },
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(plan.name, fontWeight = FontWeight.ExtraBold, color = readableBrand(), modifier = Modifier.weight(1f))
                        Text("${formatCurrency(plan.weeklyAmountNgn)}/wk", fontWeight = FontWeight.ExtraBold, color = readableSuccess())
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(plan.coverageSummary, style = MaterialTheme.typography.bodySmall, color = readableMuted())
                }
            }
        }

        if ((chosenPlan?.maxDependents ?: 0) > 0) {
            OutlinedTextField(
                value = dependentsText,
                onValueChange = { dependentsText = it },
                label = { Text("Dependents Names (up to ${chosenPlan?.maxDependents})") },
                placeholder = { Text("e.g. Amina (Spouse), David (Child)") },
                colors = tfColors,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        OutlinedTextField(
            value = hospital,
            onValueChange = { hospital = it },
            label = { Text("Preferred Hospital / Clinic (optional)") },
            placeholder = { Text("e.g. Reddington, Lagoon, Cedarcrest Abuja") },
            singleLine = true,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text("Auto-deduct weekly contribution from wallet", style = MaterialTheme.typography.bodySmall)
            Switch(checked = autoDeduct, onCheckedChange = { autoDeduct = it })
        }

        Button(
            onClick = {
                onEnrollHmo(
                    selectedTier,
                    if (dependentsText.isBlank()) 0 else dependentsText.split(",").count { it.isNotBlank() },
                    dependentsText.trim(),
                    hospital.trim(),
                    autoDeduct,
                )
            },
            enabled = !loading && chosenPlan != null,
            colors = ButtonDefaults.buttonColors(
                containerColor = BrandMaroon,
                contentColor = Color.White,
            ),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().height(52.dp),
        ) {
            if (loading) {
                CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
            } else {
                Text(
                    if (active == null) {
                        "Enroll & Pay 1st Week (${formatCurrency(chosenPlan?.weeklyAmountNgn ?: 0)})"
                    } else {
                        "Switch / Renew ${chosenPlan?.name ?: "HMO"} (${formatCurrency(chosenPlan?.weeklyAmountNgn ?: 0)})"
                    },
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                )
            }
        }
        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun CarInsuranceTab(
    welfare: DriverWelfareOverviewDto?,
    loading: Boolean,
    onEnrollOrPayInsurance: (tier: String, frequency: String, plate: String, model: String, valueNgn: Int) -> Unit,
) {
    val active = welfare?.insurancePolicy
    var selectedTier by remember(active?.planTier) { mutableStateOf(active?.planTier ?: "third_party") }
    var frequency by remember(active?.paymentFrequency) { mutableStateOf(active?.paymentFrequency ?: "weekly") }
    var plate by remember(active?.vehiclePlate, welfare?.vehiclePlate) {
        mutableStateOf(active?.vehiclePlate?.ifBlank { welfare?.vehiclePlate.orEmpty() } ?: welfare?.vehiclePlate.orEmpty())
    }
    var model by remember(active?.vehicleModel) { mutableStateOf(active?.vehicleModel.orEmpty()) }
    var valueText by remember(active?.vehicleValueNgn) {
        mutableStateOf(if ((active?.vehicleValueNgn ?: 0.0) > 0) active!!.vehicleValueNgn.toInt().toString() else "4500000")
    }

    val plans = welfare?.insurancePlans.orEmpty()
    val chosen = plans.firstOrNull { it.tier == selectedTier }
    val installment = when (frequency) {
        "annual" -> chosen?.annualPremiumNgn ?: 0
        "monthly" -> chosen?.monthlyInstallmentNgn ?: 0
        else -> chosen?.weeklyInstallmentNgn ?: 0
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (active != null) {
            Surface(
                color = Color(0xFF1F0A0D),
                shape = RoundedCornerShape(18.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("ACTIVE CAR INSURANCE · ${active.policyNumber}", color = Color(0xFFFDE68A), fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                    Text(active.planName, color = Color.White, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold))
                    Text("Plate: ${active.vehiclePlate} · Paid ${formatCurrency(active.totalPaidNgn)} of ${formatCurrency(active.annualPremiumNgn)}/yr", color = Color(0xFFD6C7C9), fontSize = 12.sp)
                    Text("Installment: ${formatCurrency(active.installmentAmountNgn)} (${active.paymentFrequency})", color = Color(0xFF6EE7B7), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        val tfColors = tagRideTextFieldColors()
        Text("Select Car Insurance Category", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
        plans.forEach { plan ->
            val selected = selectedTier == plan.tier
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(
                    containerColor = if (selected) softSuccessContainer() else MaterialTheme.colorScheme.surface,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(
                        width = if (selected) 2.dp else 1.dp,
                        color = if (selected) readableSuccess() else MaterialTheme.colorScheme.outline.copy(alpha = 0.4f),
                        shape = RoundedCornerShape(16.dp),
                    )
                    .clickable { selectedTier = plan.tier },
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(plan.name, fontWeight = FontWeight.ExtraBold, color = readableSuccess(), modifier = Modifier.weight(1f))
                        Text("${formatCurrency(plan.annualPremiumNgn)}/yr", fontWeight = FontWeight.ExtraBold, color = readableBrand())
                    }
                    Text(
                        "From ${formatCurrency(plan.weeklyInstallmentNgn)}/wk · ${formatCurrency(plan.monthlyInstallmentNgn)}/mo",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = readableSuccess(),
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(plan.coverageSummary, style = MaterialTheme.typography.bodySmall, color = readableMuted())
                }
            }
        }

        Text("Payment Frequency", fontWeight = FontWeight.Bold, fontSize = 13.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("weekly" to "Weekly", "monthly" to "Monthly", "annual" to "Annual").forEach { (key, label) ->
                FilterChip(
                    selected = frequency == key,
                    onClick = { frequency = key },
                    label = { Text(label) },
                    colors = FilterChipDefaults.filterChipColors(
                        containerColor = MaterialTheme.colorScheme.surfaceVariant,
                        labelColor = MaterialTheme.colorScheme.onSurface,
                        selectedContainerColor = BrandMaroon,
                        selectedLabelColor = Color.White,
                    ),
                )
            }
        }

        OutlinedTextField(
            value = plate,
            onValueChange = { plate = it.uppercase() },
            label = { Text("Vehicle Plate Number *") },
            placeholder = { Text("e.g. ABC-123XY") },
            singleLine = true,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = model,
            onValueChange = { model = it },
            label = { Text("Car Make & Model") },
            placeholder = { Text("e.g. Toyota Corolla 2014") },
            singleLine = true,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = valueText,
            onValueChange = { valueText = it.filter { ch -> ch.isDigit() }.take(9) },
            label = { Text("Estimated Vehicle Value (₦)") },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            singleLine = true,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )

        Button(
            onClick = {
                onEnrollOrPayInsurance(
                    selectedTier,
                    frequency,
                    plate.trim(),
                    model.trim(),
                    valueText.toIntOrNull() ?: 0,
                )
            },
            enabled = !loading && chosen != null && plate.trim().length >= 3,
            colors = ButtonDefaults.buttonColors(
                containerColor = Success,
                contentColor = Color.White,
            ),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().height(52.dp),
        ) {
            if (loading) {
                CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
            } else {
                Text("Pay ${formatCurrency(installment)} ($frequency) & Activate Cover", fontWeight = FontWeight.ExtraBold, color = Color.White)
            }
        }
        Spacer(Modifier.height(16.dp))
    }
}
