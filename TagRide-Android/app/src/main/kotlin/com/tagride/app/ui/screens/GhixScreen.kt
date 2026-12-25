package com.tagride.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.width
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
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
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
import com.tagride.app.data.remote.GhixGuaranteeRequestDto
import com.tagride.app.data.remote.GhixGuarantorCheckDto
import com.tagride.app.data.remote.GhixLoanDto
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Danger
import com.tagride.app.ui.theme.Success
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableInfo
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.readableWarning
import com.tagride.app.ui.theme.softDangerContainer
import com.tagride.app.ui.theme.softInfoContainer
import com.tagride.app.ui.theme.softSuccessContainer
import com.tagride.app.ui.theme.softWarningContainer
import com.tagride.app.util.formatCurrency
import com.tagride.app.viewmodel.DriverUiState
import kotlin.math.ceil
import kotlin.math.roundToInt

private val COMMON_CAR_PARTS = listOf(
    "4 Tyres Set",
    "Car Battery",
    "Brake Pads & Discs",
    "Alternator",
    "Shock Absorbers",
    "Engine Service Kit",
    "AC Compressor",
    "Radiator",
)

private data class GhixTenorOption(
    val months: Int,
    val interestRate: Int,
    val title: String,
    val badge: String,
)

private val GHIX_TENOR_OPTIONS = listOf(
    GhixTenorOption(1, 5, "1 Month", "5% interest"),
    GhixTenorOption(3, 10, "3 Months", "10% interest"),
    GhixTenorOption(6, 15, "6 Months", "15% interest"),
)

@Composable
fun GhixScreen(
    state: DriverUiState,
    onBack: () -> Unit,
    onRefresh: () -> Unit,
    onCheckGuarantor: (Int, String) -> Unit,
    onClearGuarantorCheck: (Int) -> Unit,
    onSubmitRequest: (
        partName: String,
        partCategory: String,
        partDetails: String,
        principalNgn: Int,
        tenorMonths: Int,
        guarantors: List<String>,
        onSuccess: () -> Unit,
    ) -> Unit,
    onRespondGuarantee: (String, String) -> Unit,
    onRepayLoan: (String, Int, String) -> Unit,
    onPayGuaranteeShare: (String, Int, String) -> Unit,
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

    val overview = state.ghix
    val pendingGuaranteeCount = overview?.guaranteeRequests?.count {
        it.status == "pending" || it.status == "charged"
    } ?: 0

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            Surface(color = Color(0xFF1F0A0D), shadowElevation = 4.dp) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 10.dp),
                ) {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Filled.ArrowBack, contentDescription = "Back", tint = Color.White)
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "GHIX · CAR PARTS FINANCING",
                            color = Color(0xFFFDE68A),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                        )
                        Text(
                            text = "Get Parts Now · Pay Little by Little",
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
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            TabRow(
                selectedTabIndex = selectedTab,
                containerColor = MaterialTheme.colorScheme.surface,
                contentColor = readableBrand(),
            ) {
                Tab(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    text = { Text("Request Parts", fontWeight = FontWeight.SemiBold) },
                )
                Tab(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    text = {
                        val count = overview?.myLoans?.size ?: 0
                        Text("My Loans ($count)", fontWeight = FontWeight.SemiBold)
                    },
                )
                Tab(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    text = {
                        Text(
                            if (pendingGuaranteeCount > 0) "Guarantees ($pendingGuaranteeCount)" else "Guarantees",
                            fontWeight = FontWeight.SemiBold,
                        )
                    },
                )
            }

            if (state.ghixLoading && overview == null) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = readableBrand())
                }
            } else {
                when (selectedTab) {
                    0 -> GhixRequestTab(
                        state = state,
                        onCheckGuarantor = onCheckGuarantor,
                        onClearGuarantorCheck = onClearGuarantorCheck,
                        onSubmit = { part, details, amount, tenor, guarantors ->
                            onSubmitRequest(
                                part,
                                "spare_parts",
                                details,
                                amount,
                                tenor,
                                guarantors,
                            ) { selectedTab = 1 }
                        },
                    )
                    1 -> GhixMyLoansTab(
                        loans = overview?.myLoans.orEmpty(),
                        loading = state.ghixLoading,
                        onRepay = onRepayLoan,
                    )
                    2 -> GhixGuaranteesTab(
                        requests = overview?.guaranteeRequests.orEmpty(),
                        loading = state.ghixLoading,
                        onRespond = onRespondGuarantee,
                        onPayShare = onPayGuaranteeShare,
                    )
                }
            }
        }
    }
}

@Composable
private fun GhixRequestTab(
    state: DriverUiState,
    onCheckGuarantor: (Int, String) -> Unit,
    onClearGuarantorCheck: (Int) -> Unit,
    onSubmit: (part: String, details: String, amount: Int, tenorMonths: Int, guarantors: List<String>) -> Unit,
) {
    var partName by remember { mutableStateOf("") }
    var partDetails by remember { mutableStateOf("") }
    var amountText by remember { mutableStateOf("50000") }
    var selectedTenor by remember { mutableIntStateOf(3) }
    val guarantors = remember { mutableStateListOf("", "", "", "", "") }

    val principal = amountText.filter { it.isDigit() }.toIntOrNull() ?: 0
    val activePlan = GHIX_TENOR_OPTIONS.first { it.months == selectedTenor }
    val interestAmount = ((principal * activePlan.interestRate) / 100.0).roundToInt()
    val totalRepayable = principal + interestAmount
    val monthlyPay = if (totalRepayable > 0) ceil(totalRepayable.toDouble() / activePlan.months).toInt() else 0
    val weeklyPay = if (totalRepayable > 0) ceil(totalRepayable.toDouble() / (activePlan.months * 4)).toInt() else 0
    val dailyPay = if (totalRepayable > 0) ceil(totalRepayable.toDouble() / (activePlan.months * 30)).toInt() else 0

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (state.ghix?.hasOutstandingLoan == true) {
            Surface(
                color = softDangerContainer(),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = "You currently have an active or pending GHIX obligation. Finish paying it off in 'My Loans' before applying for another car part.",
                    color = readableDanger(),
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                    modifier = Modifier.padding(12.dp),
                )
            }
        }

        val tfColors = tagRideTextFieldColors()
        // Step 1: Select or Type Car Part
        Text("1. Select or Enter Car Part", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        ) {
            COMMON_CAR_PARTS.forEach { part ->
                FilterChip(
                    selected = partName == part,
                    onClick = { partName = part },
                    label = { Text(part) },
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
            value = partName,
            onValueChange = { partName = it },
            label = { Text("Car Part Name *") },
            placeholder = { Text("e.g. 4 Tyres Set, Brake Pads, Alternator") },
            singleLine = true,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = partDetails,
            onValueChange = { partDetails = it },
            label = { Text("Car Model / Spare Parts Vendor (optional)") },
            placeholder = { Text("e.g. Toyota Corolla 2012 · Ladipo / Apo Mechanic Village") },
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )

        // Step 2: Amount & Repayment Plan (1m/5%, 3m/10%, 6m/15%)
        Text("2. Cost & Little-by-Little Plan", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
        OutlinedTextField(
            value = amountText,
            onValueChange = { amountText = it.filter { ch -> ch.isDigit() }.take(7) },
            label = { Text("Part Cost in Naira (₦5,000 – ₦2,000,000) *") },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            singleLine = true,
            colors = tfColors,
            modifier = Modifier.fillMaxWidth(),
        )

        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            GHIX_TENOR_OPTIONS.forEach { option ->
                val selected = selectedTenor == option.months
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = if (selected) BrandMaroon else MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier
                        .weight(1f)
                        .clickable { selectedTenor = option.months },
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.padding(vertical = 12.dp, horizontal = 6.dp),
                    ) {
                        Text(
                            text = option.title,
                            color = if (selected) Color.White else MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 14.sp,
                        )
                        Text(
                            text = option.badge,
                            color = if (selected) Color(0xFFFDE68A) else readableMuted(),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }

        // Live Repayment Breakdown Card
        if (principal >= 5000) {
            Surface(
                color = Color(0xFF1F0A0D),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Part Price", color = Color(0xFFD6C7C9), fontSize = 12.sp)
                        Text(formatCurrency(principal), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                    ) {
                        Text("Interest (${activePlan.interestRate}% for ${activePlan.title})", color = Color(0xFFD6C7C9), fontSize = 12.sp)
                        Text("+${formatCurrency(interestAmount)}", color = Color(0xFFFDE68A), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                    ) {
                        Text("Total Repayable", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text(formatCurrency(totalRepayable), color = Color(0xFF6EE7B7), fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "Pay little by little: ~${formatCurrency(dailyPay)}/day · ${formatCurrency(weeklyPay)}/wk · ${formatCurrency(monthlyPay)}/mo",
                        color = Color(0xFFE2E8F0),
                        fontSize = 11.sp,
                    )
                }
            }
        }

        // Step 3: 5 Eligible Driver Guarantors
        Text("3. Bring 5 Eligible TagRide Drivers as Guarantors", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
        Surface(
            color = softWarningContainer(),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, readableWarning(), RoundedCornerShape(12.dp)),
        ) {
            Text(
                text = "Guarantor Rules: Each of the 5 drivers must (1) have NO outstanding GHIX loan, and (2) have spent at least 3 months (90 days) on TagRide. If you fail to repay, the remaining balance is split equally across all 5 guarantors.",
                color = readableWarning(),
                style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.padding(12.dp),
            )
        }

        for (i in 0 until 5) {
            val check: GhixGuarantorCheckDto? = state.ghixGuarantorChecks[i]
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    OutlinedTextField(
                        value = guarantors[i],
                        onValueChange = {
                            guarantors[i] = it
                            onClearGuarantorCheck(i)
                        },
                        label = { Text("Guarantor #${i + 1} (Email or Phone)") },
                        singleLine = true,
                        colors = tfColors,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedButton(
                        onClick = { onCheckGuarantor(i, guarantors[i]) },
                        enabled = !state.ghixLoading && guarantors[i].trim().length >= 3,
                        shape = RoundedCornerShape(10.dp),
                    ) {
                        Text("Check", fontWeight = FontWeight.Bold)
                    }
                }
                if (check != null) {
                    Text(
                        text = if (check.eligible) {
                            "✓ ${check.driverName ?: check.identifier} — Eligible (${check.tenureDays} days on TagRide, no active loan)"
                        } else {
                            "✕ ${check.reason ?: "Not eligible"}"
                        },
                        color = if (check.eligible) readableSuccess() else readableDanger(),
                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                        modifier = Modifier.padding(start = 4.dp, top = 3.dp),
                    )
                }
            }
        }

        Spacer(Modifier.height(4.dp))
        val allFiveFilled = guarantors.all { it.trim().length >= 3 }
        Button(
            onClick = {
                onSubmit(
                    partName.trim(),
                    partDetails.trim(),
                    principal,
                    selectedTenor,
                    guarantors.map { it.trim() },
                )
            },
            enabled = !state.ghixLoading &&
                state.ghix?.hasOutstandingLoan != true &&
                partName.trim().length >= 2 &&
                principal in 5000..2000000 &&
                allFiveFilled,
            colors = ButtonDefaults.buttonColors(
                containerColor = BrandMaroon,
                contentColor = Color.White,
            ),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().height(54.dp),
        ) {
            if (state.ghixLoading) {
                CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
            } else {
                Text("Submit GHIX Car Parts Request", fontWeight = FontWeight.ExtraBold, color = Color.White)
            }
        }
        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun GhixMyLoansTab(
    loans: List<GhixLoanDto>,
    loading: Boolean,
    onRepay: (loanId: String, amountNgn: Int, method: String) -> Unit,
) {
    if (loans.isEmpty()) {
        Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
            Text(
                text = "You have no GHIX car parts requests yet. Switch to 'Request Parts' to get spare parts and pay little by little.",
                color = readableMuted(),
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        return
    }

    val tfColors = tagRideTextFieldColors()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        loans.forEach { loan ->
            var repayInput by remember(loan.id) { mutableStateOf(loan.dailyInstallmentNgn.toInt().coerceAtLeast(1000).toString()) }
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = loan.partName,
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold),
                            modifier = Modifier.weight(1f),
                        )
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = when (loan.status) {
                                "active" -> softSuccessContainer()
                                "paid_off" -> softInfoContainer()
                                "defaulted" -> softDangerContainer()
                                else -> softWarningContainer()
                            },
                        ) {
                            Text(
                                text = when (loan.status) {
                                    "pending_guarantors" -> "GUARANTORS ${loan.acceptedGuarantorsCount}/${loan.requiredGuarantorsCount}"
                                    else -> loan.status.replace('_', ' ').uppercase()
                                },
                                color = when (loan.status) {
                                    "active" -> readableSuccess()
                                    "paid_off" -> readableInfo()
                                    "defaulted" -> readableDanger()
                                    else -> readableWarning()
                                },
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                    }

                    Text(
                        text = "${loan.tenorMonths} Month(s) · ${loan.interestRate.toInt()}% interest · Total ${formatCurrency(loan.totalRepayableNgn)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = readableMuted(),
                    )

                    LinearProgressIndicator(
                        progress = (loan.progressPercent / 100f).coerceIn(0f, 1f),
                        color = if (loan.status == "defaulted") readableDanger() else readableSuccess(),
                        modifier = Modifier.fillMaxWidth().height(8.dp),
                    )
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Paid: ${formatCurrency(loan.amountPaidNgn)}", fontSize = 12.sp, color = readableSuccess(), fontWeight = FontWeight.Bold)
                        Text("Remaining: ${formatCurrency(loan.remainingBalanceNgn)}", fontSize = 12.sp, color = readableBrand(), fontWeight = FontWeight.Bold)
                    }

                    // 5 Guarantors Status List
                    if (loan.guarantors.isNotEmpty()) {
                        Text("5 Driver Guarantors:", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        loan.guarantors.forEach { g ->
                            Row(
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text("• ${g.driverName}", fontSize = 12.sp, modifier = Modifier.weight(1f))
                                Text(
                                    text = if (g.status == "charged") {
                                        "CHARGED ${formatCurrency(g.liabilityAmountNgn)}"
                                    } else {
                                        g.status.uppercase()
                                    },
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = when (g.status) {
                                        "accepted", "settled" -> readableSuccess()
                                        "declined", "charged" -> readableDanger()
                                        else -> readableWarning()
                                    },
                                )
                            }
                        }
                    }

                    // Little-by-Little Repayment Box
                    if ((loan.status == "active" || loan.status == "defaulted") && loan.remainingBalanceNgn > 0) {
                        Spacer(Modifier.height(4.dp))
                        Text("Pay Little by Little", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf(2000, 5000, 10000).forEach { amt ->
                                FilterChip(
                                    selected = repayInput == amt.toString(),
                                    onClick = { repayInput = amt.toString() },
                                    label = { Text(formatCurrency(amt)) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                        labelColor = MaterialTheme.colorScheme.onSurface,
                                        selectedContainerColor = BrandMaroon,
                                        selectedLabelColor = Color.White,
                                    ),
                                )
                            }
                        }
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            OutlinedTextField(
                                value = repayInput,
                                onValueChange = { repayInput = it.filter { ch -> ch.isDigit() }.take(7) },
                                label = { Text("Amount (₦)") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                singleLine = true,
                                colors = tfColors,
                                modifier = Modifier.weight(1f),
                            )
                            Button(
                                onClick = {
                                    val amt = repayInput.toIntOrNull() ?: 0
                                    if (amt >= 500) onRepay(loan.id, amt, "wallet")
                                },
                                enabled = !loading && (repayInput.toIntOrNull() ?: 0) >= 500,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Success,
                                    contentColor = Color.White,
                                ),
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Text("Pay Now", fontWeight = FontWeight.Bold, color = Color.White)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun GhixGuaranteesTab(
    requests: List<GhixGuaranteeRequestDto>,
    loading: Boolean,
    onRespond: (guaranteeId: String, action: String) -> Unit,
    onPayShare: (guaranteeId: String, amountNgn: Int, method: String) -> Unit,
) {
    if (requests.isEmpty()) {
        Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
            Text(
                text = "No driver has nominated you as a GHIX guarantor yet.",
                color = readableMuted(),
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        requests.forEach { req ->
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "${req.borrowerName} · ${req.partName}",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    )
                    Text(
                        text = "Loan: ${formatCurrency(req.totalRepayableNgn)} (${req.tenorMonths}m @ ${req.interestRate.toInt()}%)",
                        style = MaterialTheme.typography.bodySmall,
                        color = readableMuted(),
                    )
                    Text(
                        text = "Status: ${req.status.uppercase()} · Loan: ${req.loanStatus.replace('_', ' ').uppercase()}",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (req.status == "charged") readableDanger() else readableBrand(),
                    )
                    if (req.status == "pending") {
                        Surface(color = softWarningContainer(), shape = RoundedCornerShape(10.dp)) {
                            Text(
                                text = "By accepting, you agree that if ${req.borrowerName} fails to repay, your 1/5 guarantor share (up to ${formatCurrency(req.estimatedShareIfDefaultNgn)}) will be payable by you.",
                                color = readableWarning(),
                                fontSize = 11.sp,
                                modifier = Modifier.padding(10.dp),
                            )
                        }
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                        ) {
                            OutlinedButton(
                                onClick = { onRespond(req.id, "decline") },
                                enabled = !loading,
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("Decline", color = readableDanger(), fontWeight = FontWeight.Bold)
                            }
                            Button(
                                onClick = { onRespond(req.id, "accept") },
                                enabled = !loading,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Success,
                                    contentColor = Color.White,
                                ),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("Accept Guarantee", fontWeight = FontWeight.Bold, color = Color.White)
                            }
                        }
                    } else if (req.status == "charged" && req.remainingLiabilityNgn > 0) {
                        Text(
                            text = "Borrower defaulted. Your remaining 1/5 share: ${formatCurrency(req.remainingLiabilityNgn)}",
                            color = readableDanger(),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                        Button(
                            onClick = { onPayShare(req.id, req.remainingLiabilityNgn.toInt(), "wallet") },
                            enabled = !loading,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = BrandMaroon,
                                contentColor = Color.White,
                            ),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Pay Guarantor Share (${formatCurrency(req.remainingLiabilityNgn)})", color = Color.White)
                        }
                    }
                }
            }
        }
    }
}
