package com.tagride.app.data.remote

import com.google.gson.annotations.SerializedName

data class FullnameDto(
    val firstname: String = "",
    val lastname: String = "",
) {
    val displayName: String
        get() = listOf(firstname, lastname).filter { it.isNotBlank() }.joinToString(" ")
}

data class SavedPlaceDto(
    val label: String = "other",
    val address: String = "",
)

data class SavedPlacesResponse(val savedPlaces: List<SavedPlaceDto> = emptyList())

data class SavedPlacesRequest(val savedPlaces: List<SavedPlaceDto>)

data class UserDto(
    @SerializedName("_id") val id: String = "",
    val fullname: FullnameDto = FullnameDto(),
    val email: String = "",
    val phone: String = "",
    val phoneVerified: Boolean = false,
    val rides: List<RideDto> = emptyList(),
    val emailVerified: Boolean = false,
    val socketId: String? = null,
    val rating: Double = 5.0,
    val ratingCount: Int = 0,
    val savedPlaces: List<SavedPlaceDto> = emptyList(),
)

data class VehicleDto(
    val color: String = "",
    val number: String = "",
    val capacity: Int = 0,
    val type: String = "",
    val make: String = "",
    val model: String = "",
) {
    val makeModel: String
        get() = listOf(make, model).filter { it.isNotBlank() }.joinToString(" ")
}

data class WalletTransactionDto(
    val type: String = "",
    val amount: Double = 0.0,
    val description: String = "",
    val timestamp: String? = null,
)

data class WalletDto(
    val balance: Double = 0.0,
    val debtLimit: Double = -1000.0,
    val transactions: List<WalletTransactionDto> = emptyList(),
)

data class DriverDto(
    @SerializedName("_id") val id: String = "",
    val fullname: FullnameDto = FullnameDto(),
    val email: String = "",
    val phone: String = "",
    val phoneVerified: Boolean = false,
    val vehicle: VehicleDto = VehicleDto(),
    val status: String = "inactive",
    val rides: List<RideDto> = emptyList(),
    val wallet: WalletDto = WalletDto(),
    val rating: Double = 5.0,
    val ratingCount: Int = 0,
    val bankDetails: BankDetailsDto? = null,
    val autoBuyDailyPass: Boolean = false,
    val workingArea: String = "",
    val serviceMode: String = "ride",
    val destinationMode: String = "",
    val breakUntil: String? = null,
)

data class ChatMessageDto(
    val msg: String = "",
    val by: String = "", // "user" or "driver"
    val time: String = "",
    val rideId: String? = null,
)

data class SendChatMessageRequest(
    val rideId: String,
    val msg: String,
    val time: String = "",
)

data class SendChatMessageResponse(
    val message: ChatMessageDto? = null,
)

data class ChatDetailsResponse(
    val user: UserDto? = null,
    val driver: DriverDto? = null,
    val messages: List<ChatMessageDto> = emptyList(),
)

data class RatingDto(
    val rating: Int = 5,
    val review: String = "",
    val createdAt: String? = null,
)

data class RideDto(
    @SerializedName("_id") val id: String = "",
    val pickup: String = "",
    val pickupCoords: RoutePointDto? = null,
    val destination: String = "",
    val fare: Int = 0,
    val status: String = "pending",
    val otp: String? = null,
    val vehicle: String = "",
    val distance: Int = 0,
    val duration: Int = 0,
    val polyline: String? = null,
    val driver: DriverDto? = null,
    val user: UserDto? = null,
    val createdAt: String? = null,
    val arrivedAt: String? = null,
    val paymentMethod: String = "cash",
    val paymentStatus: String = "pending",
    val commission: Int = 0,
    val riderRating: RatingDto? = null,
    val driverRating: RatingDto? = null,
    val pickupDistanceKm: Double? = null,
    val longPickupFeeStatus: String? = null,
    val longPickupFeeNgn: Int = 0,
    val longPickupDistanceKm: Double? = null,
    val longPickupFeeApproved: Boolean = false,
)

data class FareDto(
    val auto: Int = 0,
    val car: Int = 0,
)

data class DeliveryParcelDto(
    val category: String = "small_goods",
    val weightKg: Double = 0.5,
    val notes: String = "",
)

data class DeliveryRecipientDto(
    val name: String = "",
    val phone: String = "",
)

data class DeliveryQuoteDto(
    val fare: Int = 0,
    val currency: String = "NGN",
    val category: String = "",
    val weightKg: Double = 0.0,
    val termsVersion: String = "",
    val termsText: String = "",
    val distanceMeters: Long = 0,
    val durationSeconds: Long = 0,
)

data class DeliveryDto(
    @SerializedName("_id") val id: String = "",
    val pickup: String = "",
    val destination: String = "",
    val recipient: DeliveryRecipientDto = DeliveryRecipientDto(),
    val parcel: DeliveryParcelDto = DeliveryParcelDto(),
    val fare: Int = 0,
    val status: String = "pending",
    val paymentMethod: String = "cash",
    val paymentStatus: String = "pending",
    val pickupCode: String? = null,
    val handoffCode: String? = null,
    val courier: DriverDto? = null,
    val supportStatus: String = "none",
    val failureReason: String? = null,
    val dispatchExpiresAt: String? = null,
    val createdAt: String? = null,
)

data class DeliveryQuoteResponse(val quote: DeliveryQuoteDto = DeliveryQuoteDto())

data class DeliveryBookingResponse(
    val delivery: DeliveryDto = DeliveryDto(),
    val offersSent: Int = 0,
    val replayed: Boolean = false,
)

data class DeliveryHistoryResponse(val deliveries: List<DeliveryDto> = emptyList())

data class DeliveryDispatchResponse(val offersSent: Int = 0)

data class DeliveryQuoteRequest(
    val pickup: String,
    val destination: String,
    val parcel: DeliveryParcelDto,
)

data class DeliveryRequestDto(
    val pickup: String,
    val destination: String,
    val recipient: DeliveryRecipientDto,
    val parcel: DeliveryParcelDto,
    val termsVersion: String,
    val expectedFare: Int,
)

data class LoginRequest(val email: String, val password: String)

data class RegisterRequest(
    val fullname: FullnameDto,
    val email: String? = null,
    val password: String,
    val phone: String,
    val phoneVerificationToken: String,
)

data class PhoneVerificationStartRequest(
    val phone: String,
    val userType: String,
    val email: String? = null,
    val channel: String = "sms",
)

data class PhoneVerificationStartResponse(
    val challengeId: String = "",
    val phone: String = "",
    val userType: String = "",
    val channel: String = "sms",
    val expiresAt: String = "",
    val resendAfterSeconds: Int = 30,
)

data class PhoneVerificationCheckRequest(
    val challengeId: String,
    val phone: String,
    val userType: String,
    val otp: String,
)

data class PhoneVerificationCheckResponse(
    val phoneVerificationToken: String = "",
    val phone: String = "",
    val userType: String = "",
    val expiresInSeconds: Int = 900,
)

data class AuthResponse(
    val message: String? = null,
    val token: String,
    val user: UserDto,
)

data class ProfileResponse(val user: UserDto)

data class UpdateProfileRequest(
    val fullname: FullnameDto,
    val phone: String,
)

data class UpdateProfileResponse(
    val message: String? = null,
    val user: UserDto,
)

data class MessageResponse(val message: String? = null)

data class ForgotPasswordRequest(val email: String)

data class EmailVerificationRequest(val token: String)

data class ResetPasswordRequest(val token: String, val password: String)

data class DriverUpdateData(
    val fullname: FullnameDto? = null,
    val phone: String? = null,
    val vehicle: VehicleDto? = null,
)

data class DriverUpdateRequest(val driverData: DriverUpdateData)

data class DriverUpdateResponse(
    val message: String? = null,
    val driver: DriverDto,
)

data class CreateRideRequest(
    val pickup: String,
    val destination: String,
    val vehicleType: String,
    val paymentMethod: String = "cash",
    val pickupLat: Double? = null,
    val pickupLng: Double? = null,
)

data class CancelRideRequest(@SerializedName("rideId") val rideId: String)

data class FareComponentDto(
    val base: Int = 0,
    val distance: Int = 0,
    val time: Int = 0,
)

data class FareResponse(
    val fare: FareDto = FareDto(),
    val breakdown: Map<String, FareComponentDto> = emptyMap(),
    val polyline: String? = null,
)

data class RoutePointDto(
    val lat: Double = 0.0,
    val lng: Double = 0.0,
)

data class RouteStepDto(
    val index: Int = 0,
    val instruction: String = "",
    val maneuverType: String = "continue",
    val modifier: String = "straight",
    val roadName: String = "",
    val distanceMeters: Int = 0,
    val durationSeconds: Int = 0,
    val lat: Double = 0.0,
    val lng: Double = 0.0,
)

data class RouteDetailsDto(
    val origin: RoutePointDto = RoutePointDto(),
    val destination: RoutePointDto = RoutePointDto(),
    val distanceMeters: Int = 0,
    val durationSeconds: Int = 0,
    val polyline: String? = null,
    val summary: String = "",
    val steps: List<RouteStepDto> = emptyList(),
)

data class RouteStepsResponse(
    val route: RouteDetailsDto = RouteDetailsDto(),
)

data class ReverseGeocodeResponse(
    val address: String = "",
    val lat: Double = 0.0,
    val lng: Double = 0.0,
)

data class DailyPassActiveDto(
    val id: String = "",
    val serviceType: String = "ride",
    val amountNgn: Int = 0,
    val isFreeTrial: Boolean = false,
    val reference: String = "",
    val startsAt: String? = null,
    val expiresAt: String? = null,
    val durationHours: Int = 24,
    val expiresLabel: String = "Valid for 24 hours from activation",
    val remainingMinutes: Int = 0,
    val remainingSeconds: Int = 0,
)

data class DailyPassEarningsDto(
    val todayGross: Int = 0,
    val todayPassPaid: Int = 0,
    val todayNetProfit: Int = 0,
    val todayTrips: Int = 0,
    val avgPerTrip: Int = 0,
    val weeklyGross: Int = 0,
    val weeklyPassPaid: Int = 0,
    val weeklyNetProfit: Int = 0,
    val monthlyGross: Int = 0,
    val monthlyPassPaid: Int = 0,
    val monthlyNetProfit: Int = 0,
)

data class DailyPassOverviewDto(
    val status: String = "not_purchased",
    val priceNgn: Int = 6000,
    val freeTrialEligible: Boolean = false,
    val autoBuyDailyPass: Boolean = false,
    val walletBalance: Int = 0,
    val lowBalanceAlert: Boolean = false,
    val activePass: DailyPassActiveDto? = null,
    val earnings: DailyPassEarningsDto = DailyPassEarningsDto(),
)

data class DailyPassResponse(
    val dailyPass: DailyPassOverviewDto = DailyPassOverviewDto(),
    val message: String? = null,
)

data class ActivateDailyPassRequest(
    val paymentMethod: String = "wallet",
    val useFreeTrial: Boolean = false,
    val serviceType: String = "ride",
)

data class DriverStatusLocationDto(val ltd: Double, val lng: Double)

data class DriverStatusRequest(
    val status: String,
    val location: DriverStatusLocationDto? = null,
)

data class DriverPreferencesRequest(
    val autoBuyDailyPass: Boolean? = null,
    val workingArea: String? = null,
    val serviceMode: String? = null,
    val destinationMode: String? = null,
    val breakUntil: String? = null,
)

data class DriverPreferencesDto(
    val autoBuyDailyPass: Boolean = false,
    val workingArea: String = "Lagos (Ikeja)",
    val serviceMode: String = "ride",
    val destinationMode: String = "",
    val breakUntil: String? = null,
)

data class DriverPreferencesResponse(
    val preferences: DriverPreferencesDto = DriverPreferencesDto(),
    val message: String? = null,
)

data class PendingRidesResponse(
    val rides: List<RideDto> = emptyList(),
)

data class ArrivedRequest(val rideId: String)

data class DriverCancelRequest(val rideId: String, val reason: String = "other")

data class DriverDocumentDto(
    val status: String = "pending",
    val uploadedAt: String? = null,
    val reviewedAt: String? = null,
    val reviewNote: String? = null,
    val expiresAt: String? = null,
    val hasImage: Boolean = false,
)

data class DocumentsStatusResponse(
    val documents: Map<String, DriverDocumentDto> = emptyMap(),
    val documentStatus: String = "not_submitted",
)

data class SubmitDocumentDto(
    val image: String,
    val expiresAt: String? = null,
)

data class SubmitDocumentsRequest(val documents: Map<String, SubmitDocumentDto>)

data class BankDetailsDto(
    val bankName: String = "",
    val accountNumber: String = "",
    val accountName: String = "",
    val updatedAt: String? = null,
)

data class BankDetailsResponse(val bankDetails: BankDetailsDto = BankDetailsDto())

data class DriverStatsDto(
    val rating: Double = 5.0,
    val ratingCount: Int = 0,
    val tripsCompleted: Int = 0,
    val tripsCancelled: Int = 0,
    val grossEarnings: Int = 0,
    val offersReceived: Int = 0,
    val offersAccepted: Int = 0,
    val acceptanceRate: Double? = null,
    val completionRate: Double? = null,
)

data class DriverStatsResponse(val stats: DriverStatsDto = DriverStatsDto())

data class DemandCellDto(
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    val requests: Int = 0,
)

data class DemandResponse(val cells: List<DemandCellDto> = emptyList())

data class SupportTicketDto(
    @SerializedName("_id") val id: String = "",
    val category: String = "",
    val subject: String = "",
    val message: String = "",
    val status: String = "open",
    val resolutionNote: String? = null,
    val createdAt: String? = null,
)

data class SupportTicketsResponse(val tickets: List<SupportTicketDto> = emptyList())

data class CreateTicketRequest(
    val category: String,
    val subject: String,
    val message: String,
    val relatedRideId: String? = null,
    val relatedDeliveryId: String? = null,
)

data class ErrorResponse(val message: String? = null)

data class ValidationError(val msg: String? = null)

data class DriverRegisterRequest(
    val fullname: FullnameDto,
    val email: String? = null,
    val password: String,
    val phone: String,
    val phoneVerificationToken: String,
    val vehicle: VehicleDto,
)

data class DriverAuthResponse(
    val message: String? = null,
    val token: String = "",
    val driver: DriverDto = DriverDto(),
)

data class DriverProfileResponse(val driver: DriverDto)

data class ConfirmRideRequest(val rideId: String)

data class DeclineRideRequest(val rideId: String)

data class DeclineRideResponse(
    val declined: Boolean = false,
    val reassigned: Boolean = false,
    val awaitingRiderLongPickupApproval: Boolean = false,
)

data class LongPickupResponseRequest(
    val rideId: String,
    val accept: Boolean,
)

data class LongPickupResponseDto(
    val ride: RideDto? = null,
    val approved: Boolean = false,
    val driverNotified: Boolean = false,
)

data class StartRideRequest(val rideId: String, val otp: String)

data class EndRideRequest(val rideId: String)

data class WalletResponse(val wallet: WalletDto = WalletDto())

data class RateRideRequest(
    val rideId: String,
    val rating: Int,
    val review: String = "",
)

data class RateRideResponse(
    val message: String? = null,
    val ride: RideDto? = null,
)

data class SosLocationDto(val lat: Double, val lng: Double)

data class SosRequest(
    val rideId: String,
    val location: SosLocationDto? = null,
)

data class SosResponse(
    val message: String? = null,
    val emergencyNumbers: List<String> = emptyList(),
)

// GHIX Car Parts Financing DTOs
data class GhixPlanDto(
    val tenorMonths: Int = 1,
    val interestRate: Double = 5.0,
    val label: String = "",
)

data class GhixRulesDto(
    val requiredGuarantors: Int = 5,
    val minTenureDays: Int = 90,
    val minPrincipalNgn: Int = 5000,
    val maxPrincipalNgn: Int = 2000000,
    val minRepaymentNgn: Int = 500,
    val defaultSplitRule: String = "",
)

data class GhixGuarantorDto(
    val id: String = "",
    val loanId: String = "",
    val guarantorDriverId: String = "",
    val driverName: String = "",
    val driverEmail: String = "",
    val driverPhone: String = "",
    val tenureDays: Int = 0,
    val status: String = "pending",
    val liabilityAmountNgn: Double = 0.0,
    val paidAmountNgn: Double = 0.0,
)

data class GhixRepaymentDto(
    val id: String = "",
    val payerName: String = "",
    val payerRole: String = "borrower",
    val amountNgn: Double = 0.0,
    val paymentMethod: String = "wallet",
    val createdAt: String? = null,
)

data class GhixLoanDto(
    val id: String = "",
    val partName: String = "",
    val partCategory: String = "spare_parts",
    val partDetails: String = "",
    val principalNgn: Double = 0.0,
    val tenorMonths: Int = 1,
    val interestRate: Double = 5.0,
    val interestAmountNgn: Double = 0.0,
    val totalRepayableNgn: Double = 0.0,
    val amountPaidNgn: Double = 0.0,
    val remainingBalanceNgn: Double = 0.0,
    val dailyInstallmentNgn: Double = 0.0,
    val weeklyInstallmentNgn: Double = 0.0,
    val monthlyInstallmentNgn: Double = 0.0,
    val progressPercent: Int = 0,
    val status: String = "pending_guarantors",
    val acceptedGuarantorsCount: Int = 0,
    val requiredGuarantorsCount: Int = 5,
    val dueDate: String? = null,
    val createdAt: String? = null,
    val guarantors: List<GhixGuarantorDto> = emptyList(),
    val repayments: List<GhixRepaymentDto> = emptyList(),
)

data class GhixGuaranteeRequestDto(
    val id: String = "",
    val loanId: String = "",
    val borrowerName: String = "",
    val borrowerEmail: String = "",
    val borrowerPhone: String = "",
    val partName: String = "",
    val principalNgn: Double = 0.0,
    val tenorMonths: Int = 1,
    val interestRate: Double = 5.0,
    val totalRepayableNgn: Double = 0.0,
    val remainingBalanceNgn: Double = 0.0,
    val estimatedShareIfDefaultNgn: Double = 0.0,
    val loanStatus: String = "pending_guarantors",
    val status: String = "pending",
    val liabilityAmountNgn: Double = 0.0,
    val paidAmountNgn: Double = 0.0,
    val remainingLiabilityNgn: Double = 0.0,
)

data class GhixOverviewDto(
    val plans: List<GhixPlanDto> = emptyList(),
    val rules: GhixRulesDto = GhixRulesDto(),
    val driverTenureDays: Int = 0,
    val walletBalance: Double = 0.0,
    val hasOutstandingLoan: Boolean = false,
    val myLoans: List<GhixLoanDto> = emptyList(),
    val guaranteeRequests: List<GhixGuaranteeRequestDto> = emptyList(),
)

data class GhixOverviewResponse(
    val ghix: GhixOverviewDto = GhixOverviewDto(),
    val message: String? = null,
)

data class GhixGuarantorCheckDto(
    val identifier: String = "",
    val found: Boolean = false,
    val driverId: String? = null,
    val driverName: String? = null,
    val driverEmail: String? = null,
    val tenureDays: Int = 0,
    val hasOutstandingLoan: Boolean = false,
    val eligible: Boolean = false,
    val reason: String? = null,
)

data class GhixGuarantorCheckResponse(
    val guarantor: GhixGuarantorCheckDto = GhixGuarantorCheckDto(),
)

data class GhixLoanRequestBody(
    val partName: String,
    val partCategory: String = "spare_parts",
    val partDetails: String = "",
    val principalNgn: Int,
    val tenorMonths: Int,
    val guarantorIdentifiers: List<String>,
)

data class GhixRespondGuaranteeBody(val action: String)

data class GhixRepayBody(val amountNgn: Int, val paymentMethod: String = "wallet")

// Driver Welfare: Weekly HMO & Car Insurance DTOs
data class HmoPlanDto(
    val tier: String = "",
    val name: String = "",
    val weeklyAmountNgn: Int = 0,
    val maxDependents: Int = 0,
    val coverageSummary: String = "",
)

data class InsurancePlanDto(
    val tier: String = "",
    val name: String = "",
    val annualPremiumNgn: Int = 0,
    val weeklyInstallmentNgn: Int = 0,
    val monthlyInstallmentNgn: Int = 0,
    val coverageSummary: String = "",
)

data class HmoEnrollmentDto(
    val id: String = "",
    val planTier: String = "",
    val planName: String = "",
    val weeklyAmountNgn: Double = 0.0,
    val dependentsCount: Int = 0,
    val dependentsNames: String = "",
    val preferredHospital: String = "",
    val policyNumber: String = "",
    val autoDeduct: Boolean = false,
    val weeksPaid: Int = 0,
    val totalContributedNgn: Double = 0.0,
    val status: String = "active",
    val nextDueAt: String? = null,
)

data class InsurancePolicyDto(
    val id: String = "",
    val planTier: String = "",
    val planName: String = "",
    val paymentFrequency: String = "weekly",
    val installmentAmountNgn: Double = 0.0,
    val annualPremiumNgn: Double = 0.0,
    val vehiclePlate: String = "",
    val vehicleModel: String = "",
    val vehicleValueNgn: Double = 0.0,
    val policyNumber: String = "",
    val totalPaidNgn: Double = 0.0,
    val remainingAnnualNgn: Double = 0.0,
    val status: String = "active",
    val expiresAt: String? = null,
)

data class WelfarePaymentDto(
    val id: String = "",
    val welfareType: String = "",
    val planTier: String = "",
    val amountNgn: Double = 0.0,
    val paymentMethod: String = "",
    val createdAt: String? = null,
)

data class DriverWelfareOverviewDto(
    val walletBalance: Double = 0.0,
    val vehiclePlate: String = "",
    val hmoPlans: List<HmoPlanDto> = emptyList(),
    val insurancePlans: List<InsurancePlanDto> = emptyList(),
    val hmoEnrollment: HmoEnrollmentDto? = null,
    val insurancePolicy: InsurancePolicyDto? = null,
    val recentPayments: List<WelfarePaymentDto> = emptyList(),
)

data class DriverWelfareResponse(
    val welfare: DriverWelfareOverviewDto = DriverWelfareOverviewDto(),
    val message: String? = null,
)

data class HmoEnrollRequest(
    val planTier: String,
    val dependentsCount: Int = 0,
    val dependentsNames: String = "",
    val preferredHospital: String = "",
    val autoDeduct: Boolean = false,
    val payFirstWeek: Boolean = true,
    val paymentMethod: String = "wallet",
)

data class HmoPayRequest(val weeks: Int = 1, val paymentMethod: String = "wallet")

data class InsuranceEnrollRequest(
    val planTier: String,
    val paymentFrequency: String = "weekly",
    val vehiclePlate: String = "",
    val vehicleModel: String = "",
    val vehicleValueNgn: Int = 0,
    val paymentMethod: String = "wallet",
)

// Rider Ride-Now-Pay-Later DTOs
data class PayLaterProfileDto(
    val id: String = "",
    val employerName: String = "",
    val workEmail: String = "",
    val workPhone: String = "",
    val employerAddress: String = "",
    val jobTitle: String = "",
    val staffIdNumber: String = "",
    val monthlySalaryNgn: Double = 0.0,
    val salaryPayDay: Int = 28,
    val status: String = "pending_verification",
    val creditLimitNgn: Double = 0.0,
    val usedBalanceNgn: Double = 0.0,
    val availableCreditNgn: Double = 0.0,
    val reviewNote: String = "",
    val nextDueAt: String? = null,
)

data class PayLaterLedgerDto(
    val id: String = "",
    val rideId: String = "",
    val entryType: String = "",
    val amountNgn: Double = 0.0,
    val description: String = "",
    val createdAt: String? = null,
)

data class PayLaterOverviewDto(
    val profile: PayLaterProfileDto? = null,
    val eligibleToBookPayLater: Boolean = false,
    val minSalaryNgn: Int = 50000,
    val howItWorks: String = "",
    val ledger: List<PayLaterLedgerDto> = emptyList(),
)

data class PayLaterResponse(
    val payLater: PayLaterOverviewDto = PayLaterOverviewDto(),
    val message: String? = null,
)

data class PayLaterApplyRequest(
    val employerName: String,
    val workEmail: String,
    val workPhone: String,
    val employerAddress: String,
    val jobTitle: String,
    val staffIdNumber: String,
    val monthlySalaryNgn: Int,
    val salaryPayDay: Int = 28,
)

data class PayLaterRepayRequest(
    val amountNgn: Int,
    val paymentMethod: String = "bank_transfer",
)

// Vehicle Mileage Calculation, Engine Service Advisor & EV Care Tips DTOs
data class TripMileageStatsDto(
    val completedTripsCount: Int = 0,
    val todayKm: Double = 0.0,
    val weeklyKm: Double = 0.0,
    val monthlyKm: Double = 0.0,
    val totalTrackedKm: Double = 0.0,
)

data class MaintenanceItemDto(
    val id: String = "",
    val title: String = "",
    val intervalKm: Int = 5000,
    val remainingKm: Int = 5000,
    val progressPct: Int = 0,
    val status: String = "healthy",
    val note: String = "",
)

data class VehicleCareTipDto(
    val title: String = "",
    val detail: String = "",
    val category: String = "",
)

data class VehicleServiceLogDto(
    val id: String = "",
    val serviceType: String = "",
    val odometerKm: Double = 0.0,
    val costNgn: Int = 0,
    val notes: String = "",
    val engineType: String = "petrol",
    val servicedAt: String? = null,
)

data class VehicleCareOverviewDto(
    val engineType: String = "petrol",
    val engineLabel: String = "Petrol Engine",
    val isElectric: Boolean = false,
    val primaryServiceTitle: String = "Engine Oil & Oil Filter Change",
    val powertrainSummary: String = "",
    val currentOdometerKm: Double = 0.0,
    val lastServiceOdometerKm: Double = 0.0,
    val lastServiceDate: String? = null,
    val serviceIntervalKm: Int = 5000,
    val nextServiceAtKm: Double = 5000.0,
    val kmSinceLastService: Double = 0.0,
    val kmUntilNextService: Double = 5000.0,
    val serviceProgressPct: Int = 0,
    val serviceStatus: String = "healthy",
    val headlineAdvice: String = "",
    val tripMileage: TripMileageStatsDto = TripMileageStatsDto(),
    val schedule: List<MaintenanceItemDto> = emptyList(),
    val careTips: List<VehicleCareTipDto> = emptyList(),
    val electricCareTips: List<VehicleCareTipDto> = emptyList(),
    val serviceHistory: List<VehicleServiceLogDto> = emptyList(),
)

data class VehicleCareResponse(
    val vehicleCare: VehicleCareOverviewDto = VehicleCareOverviewDto(),
    val message: String? = null,
)

data class UpdateVehicleCareRequest(
    val engineType: String? = null,
    val currentOdometerKm: Double? = null,
    val lastServiceOdometerKm: Double? = null,
    val serviceIntervalKm: Int? = null,
)

data class LogVehicleServiceRequest(
    val serviceType: String? = null,
    val odometerKm: Double? = null,
    val costNgn: Int = 0,
    val notes: String = "",
)

// Paystack Payment Integration DTOs
data class PaystackInitRequest(
    val amountNgn: Int,
    val purpose: String, // "wallet_topup" | "daily_pass" | "pay_later_repay" | "ride_payment"
    val serviceType: String = "ride",
    val bookingId: String? = null,
)

data class PaystackPaymentDto(
    @SerializedName("authorization_url") val authorizationUrl: String = "",
    @SerializedName("access_code") val accessCode: String = "",
    val reference: String = "",
)

data class PaystackInitResponse(
    val payment: PaystackPaymentDto = PaystackPaymentDto(),
    val purpose: String = "",
    val amountNgn: Int = 0,
)

data class PaystackFulfillmentDto(
    val fulfilled: Boolean = false,
    val alreadyProcessed: Boolean = false,
    val reference: String = "",
    val amountNgn: Int = 0,
    val purpose: String = "",
    val dailyPassActivated: Boolean = false,
    val walletCreditedNgn: Int = 0,
    val message: String? = null,
)

data class PaystackVerifyResponse(
    val fulfillment: PaystackFulfillmentDto = PaystackFulfillmentDto(),
)
