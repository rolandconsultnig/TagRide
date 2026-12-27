package com.tagride.app.ui.screens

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
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.readableWarning
import com.tagride.app.ui.theme.softDangerContainer
import com.tagride.app.ui.theme.softSuccessContainer
import com.tagride.app.ui.theme.softWarningContainer
import com.tagride.app.util.formatCurrency
import com.tagride.app.viewmodel.HomeUiState

@Composable
fun PayLaterScreen(
    state: HomeUiState,
    onBack: () -> Unit,
    onRefresh: () -> Unit,
    onApply: (
        employerName: String,
        workEmail: String,
        workPhone: String,
        employerAddress: String,
        jobTitle: String,
        staffIdNumber: String,
        monthlySalaryNgn: Int,
        salaryPayDay: Int,
    ) -> Unit,
    onRepay: (amountNgn: Int) -> Unit,
    onRepayViaPaystack: (amountNgn: Int) -> Unit = {},
    onVerifyPaystack: () -> Unit = {},
    onClearError: () -> Unit,
    onClearMessage: () -> Unit,
) {
    val snackbarHostState = remember { SnackbarHostState() }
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

    val overview = state.payLater
    val profile = overview?.profile

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            Surface(color = Color(0xFF31080F), shadowElevation = 4.dp) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 8.dp, vertical = 10.dp),
                ) {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Filled.ArrowBack, contentDescription = "Back", tint = Color.White)
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text("TAGRIDE WORKPLACE CREDIT", color = Color(0xFFFDE68A), fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                        Text("Ride Now, Pay Later", color = Color.White, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
                    }
                    IconButton(onClick = onRefresh) {
                        Icon(Icons.Filled.Refresh, contentDescription = "Refresh", tint = Color.White)
                    }
                }
            }
        },
    ) { innerPadding ->
        if (state.payLaterLoading && overview == null) {
            Box(Modifier.fillMaxSize().padding(innerPadding), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = readableBrand())
            }
            return@Scaffold
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Surface(
                color = softSuccessContainer(),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = "Verified salary earners ride today and settle on payday — TagRide pays your driver 100% immediately upon trip completion.",
                    color = readableSuccess(),
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                    modifier = Modifier.padding(12.dp),
                )
            }

            if (profile != null && profile.status == "approved") {
                var repayInput by remember(profile.usedBalanceNgn) {
                    mutableStateOf(profile.usedBalanceNgn.toInt().coerceAtLeast(1000).toString())
                }
                Surface(
                    color = Color(0xFF065F46),
                    shape = RoundedCornerShape(20.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("VERIFIED WORKPLACE · APPROVED", color = Color(0xFFA7F3D0), fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                        Text(profile.employerName, color = Color.White, style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.ExtraBold))
                        Text("${profile.jobTitle} · Staff ID: ${profile.staffIdNumber}", color = Color(0xFFECFDF5), fontSize = 12.sp)
                        Spacer(Modifier.height(6.dp))
                        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                            Column {
                                Text("Available Credit", color = Color(0xFFA7F3D0), fontSize = 11.sp)
                                Text(formatCurrency(profile.availableCreditNgn), color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text("Used Balance", color = Color(0xFFFDE68A), fontSize = 11.sp)
                                Text(formatCurrency(profile.usedBalanceNgn), color = Color(0xFFFDE68A), fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
                            }
                        }
                        Text("Credit Limit: ${formatCurrency(profile.creditLimitNgn)} · Payday: ${profile.salaryPayDay}th of month", color = Color(0xFFD1FAE5), fontSize = 11.sp)
                    }
                }

                if (profile.usedBalanceNgn > 0) {
                    Card(shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Repay Pay-Later Balance", fontWeight = FontWeight.Bold)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                OutlinedTextField(
                                    value = repayInput,
                                    onValueChange = { repayInput = it.filter { ch -> ch.isDigit() }.take(7) },
                                    label = { Text("Amount (₦)") },
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    singleLine = true,
                                    colors = tagRideTextFieldColors(),
                                    modifier = Modifier.weight(1f),
                                )
                                Button(
                                    onClick = {
                                        val amt = repayInput.toIntOrNull() ?: 0
                                        if (amt >= 500) onRepay(amt)
                                    },
                                    enabled = !state.payLaterLoading && (repayInput.toIntOrNull() ?: 0) >= 500,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = BrandMaroon,
                                        contentColor = Color.White,
                                    ),
                                ) {
                                    Text("Repay", fontWeight = FontWeight.Bold, color = Color.White)
                                }
                            }
                            Button(
                                onClick = {
                                    val amt = repayInput.toIntOrNull() ?: 0
                                    if (amt >= 100) onRepayViaPaystack(amt)
                                },
                                enabled = !state.paystackLoading && (repayInput.toIntOrNull() ?: 0) >= 100,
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
                                        "Pay via Paystack (Bank Transfer · Card · USSD)"
                                    },
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 12.sp,
                                )
                            }
                            if (!state.pendingPaystackRef.isNullOrBlank()) {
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
                        }
                    }
                }

                if (!overview.ledger.isNullOrEmpty()) {
                    Text("Pay-Later Statement", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
                    overview.ledger.forEach { item ->
                        Card(
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(item.description, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                    Text(item.entryType.replace('_', ' ').uppercase(), fontSize = 10.sp, color = readableMuted())
                                }
                                Text(
                                    text = if (item.entryType == "repayment") "-${formatCurrency(item.amountNgn)}" else "+${formatCurrency(item.amountNgn)}",
                                    color = if (item.entryType == "repayment") readableSuccess() else readableBrand(),
                                    fontWeight = FontWeight.ExtraBold,
                                )
                            }
                        }
                    }
                }
            } else {
                if (profile != null) {
                    Surface(
                        color = if (profile.status == "rejected") softDangerContainer() else softWarningContainer(),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Text(
                                text = when (profile.status) {
                                    "pending_verification" -> "WORKPLACE VERIFICATION IN PROGRESS"
                                    "rejected" -> "APPLICATION NOT APPROVED — YOU MAY REAPPLY"
                                    else -> profile.status.uppercase()
                                },
                                color = if (profile.status == "rejected") readableDanger() else readableWarning(),
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 12.sp,
                            )
                            Text(
                                text = "${profile.employerName} (${profile.workEmail}) · Estimated limit: ${formatCurrency(profile.creditLimitNgn)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = readableMuted(),
                            )
                            if (profile.reviewNote.isNotBlank()) {
                                Text("Note: ${profile.reviewNote}", color = readableDanger(), fontSize = 12.sp)
                            }
                        }
                    }
                }

                var employerName by remember { mutableStateOf(profile?.employerName.orEmpty()) }
                var workEmail by remember { mutableStateOf(profile?.workEmail.orEmpty()) }
                var workPhone by remember { mutableStateOf(profile?.workPhone.orEmpty()) }
                var employerAddress by remember { mutableStateOf(profile?.employerAddress.orEmpty()) }
                var jobTitle by remember { mutableStateOf(profile?.jobTitle.orEmpty()) }
                var staffId by remember { mutableStateOf(profile?.staffIdNumber.orEmpty()) }
                var salaryText by remember { mutableStateOf(if ((profile?.monthlySalaryNgn ?: 0.0) > 0) profile!!.monthlySalaryNgn.toInt().toString() else "200000") }
                var payDayText by remember { mutableStateOf((profile?.salaryPayDay ?: 28).toString()) }

                val tfColors = tagRideTextFieldColors()
                Text("Apply with Your Legitimate Workplace", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
                OutlinedTextField(value = employerName, onValueChange = { employerName = it }, label = { Text("Company / Organization Name *") }, singleLine = true, colors = tfColors, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = workEmail, onValueChange = { workEmail = it }, label = { Text("Official Work Email *") }, placeholder = { Text("name@company.com") }, singleLine = true, colors = tfColors, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = workPhone, onValueChange = { workPhone = it }, label = { Text("HR / Office Phone Number *") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), singleLine = true, colors = tfColors, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = employerAddress, onValueChange = { employerAddress = it }, label = { Text("Office Address *") }, colors = tfColors, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = jobTitle, onValueChange = { jobTitle = it }, label = { Text("Job Title / Role *") }, singleLine = true, colors = tfColors, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = staffId, onValueChange = { staffId = it }, label = { Text("Staff ID / Employee Number *") }, singleLine = true, colors = tfColors, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = salaryText,
                        onValueChange = { salaryText = it.filter { ch -> ch.isDigit() }.take(8) },
                        label = { Text("Monthly Salary (₦) *") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        colors = tfColors,
                        modifier = Modifier.weight(1.4f),
                    )
                    OutlinedTextField(
                        value = payDayText,
                        onValueChange = { payDayText = it.filter { ch -> ch.isDigit() }.take(2) },
                        label = { Text("Payday (1-31)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        colors = tfColors,
                        modifier = Modifier.weight(1f),
                    )
                }

                Button(
                    onClick = {
                        onApply(
                            employerName.trim(),
                            workEmail.trim(),
                            workPhone.trim(),
                            employerAddress.trim(),
                            jobTitle.trim(),
                            staffId.trim(),
                            salaryText.toIntOrNull() ?: 0,
                            (payDayText.toIntOrNull() ?: 28).coerceIn(1, 31),
                        )
                    },
                    enabled = !state.payLaterLoading &&
                        employerName.trim().length >= 2 &&
                        workEmail.contains("@") &&
                        workPhone.trim().length >= 7 &&
                        employerAddress.trim().length >= 4 &&
                        jobTitle.trim().length >= 2 &&
                        staffId.trim().length >= 2 &&
                        (salaryText.toIntOrNull() ?: 0) >= 50000,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = BrandMaroon,
                        contentColor = Color.White,
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth().height(54.dp),
                ) {
                    if (state.payLaterLoading) {
                        CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
                    } else {
                        Text("Submit Workplace Verification", fontWeight = FontWeight.ExtraBold, color = Color.White)
                    }
                }
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}
