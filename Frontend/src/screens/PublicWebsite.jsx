import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CarFront,
  Check,
  Download,
  MapPin,
  Menu,
  PackageCheck,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";

const DEFAULT_RELEASES = {
  rider: {
    versionCode: 22,
    versionName: "2.19",
    apkUrl: "/downloads/tagride-rider.apk",
    sizeLabel: "10.5 MB",
    sha256: "1c52306fbe47a0a4d28459cb41333ca50bb4062e4e863cd79027371ab4c076e5",
    releaseNotes:
      "Clean, uncluttered Rider booking screen with live map engaged only when your driver is enroute for pickup or your trip is underway, SMS or Email OTP, Ride Now Pay Later, and Free In-App Voice Call.",
  },
  driver: {
    versionCode: 22,
    versionName: "2.19",
    apkUrl: "/downloads/tagride-driver.apk",
    sizeLabel: "10.5 MB",
    sha256: "0156b3b7e29ac7b584c1369df18fe600800c47bf0112dbcd5190405ee54a696b",
    releaseNotes:
      "Choose SMS or Email OTP during registration + Full 5-Tab Driver Command Center (Drive Map, Daily Pass & Net Profit, GHIX Car Parts, Weekly HMO & Car Insurance, Driver Hub).",
  },
};

const navigation = [
  { label: "Services", href: "#services" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Download", href: "#download" },
  { label: "For drivers", href: "#drivers" },
  { label: "Safety", href: "#safety" },
];

function PublicWebsite() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [releases, setReleases] = useState(DEFAULT_RELEASES);

  useEffect(() => {
    let active = true;
    const loadManifest = async (key, url) => {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (active && data?.versionName) {
          setReleases((prev) => ({
            ...prev,
            [key]: {
              ...prev[key],
              ...data,
              apkUrl: `/downloads/tagride-${key}.apk`,
            },
          }));
        }
      } catch {
        // Keep bundled fallback metadata if manifest fetch fails offline.
      }
    };
    loadManifest("rider", "/downloads/rider.json");
    loadManifest("driver", "/downloads/driver.json");
    return () => {
      active = false;
    };
  }, []);

  const riderDownloadHref = `${releases.rider.apkUrl}?v=${encodeURIComponent(releases.rider.versionName)}`;
  const driverDownloadHref = `${releases.driver.apkUrl}?v=${encodeURIComponent(releases.driver.versionName)}`;

  return (
    <div className="min-h-dvh bg-white text-slate-950">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-6 px-5 sm:px-8">
          <Link aria-label="TagRide home" className="shrink-0" to="/">
            <img alt="TagRide" className="h-10 w-auto" src="/tagride-logo.png" />
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-8 lg:flex">
            {navigation.map((item) => (
              <a
                className="text-sm font-medium text-slate-600 transition hover:text-[#800000]"
                href={item.href}
                key={item.label}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <Link
              className="rounded-full px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              to="/login"
            >
              Rider sign in
            </Link>
            <Link
              className="inline-flex items-center gap-2 rounded-full bg-[#800000] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#650000]"
              to="/driver/login"
            >
              Driver sign in <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>

          <button
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            className="grid size-11 place-items-center rounded-full border border-slate-200 text-slate-800 lg:hidden"
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {menuOpen && (
          <nav aria-label="Mobile navigation" className="border-t border-slate-200 bg-white px-5 py-4 lg:hidden">
            <div className="mx-auto flex max-w-7xl flex-col gap-1">
              {navigation.map((item) => (
                <a
                  className="rounded-lg px-3 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  href={item.href}
                  key={item.label}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </a>
              ))}
              <Link
                className="mt-2 rounded-lg bg-[#800000] px-3 py-3 text-center text-sm font-semibold text-white"
                onClick={() => setMenuOpen(false)}
                to="/login"
              >
                Get started
              </Link>
            </div>
          </nav>
        )}
      </header>

      <main>
        <section className="relative isolate overflow-hidden bg-[#faf7f5]">
          <div
            aria-hidden="true"
            className="absolute -right-36 -top-32 -z-10 size-[34rem] rounded-full bg-[#f1e0dd] blur-3xl"
          />
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[1.02fr_.98fr] lg:gap-16 lg:py-24">
            <div className="max-w-2xl">
              <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#e4c9c4] bg-white/80 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#800000]">
                <MapPin aria-hidden="true" size={14} />
                Rides and small-parcel delivery
              </p>
              <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
                Your next journey,
                <span className="block text-[#800000]">made easier.</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
                Get where you need to go with a passenger ride, or send a small
                parcel across town with a motorcycle courier.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <a
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#800000] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#800000]/15 transition hover:-translate-y-0.5 hover:bg-[#650000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#800000]"
                  download={`tagride-rider-v${releases.rider.versionName}.apk`}
                  href={riderDownloadHref}
                >
                  Download Rider App (v{releases.rider.versionName}){" "}
                  <Download aria-hidden="true" size={17} />
                </a>
                <a
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-[#800000] bg-white px-6 py-3 text-sm font-semibold text-[#800000] transition hover:-translate-y-0.5 hover:bg-[#800000] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#800000]"
                  download={`tagride-driver-v${releases.driver.versionName}.apk`}
                  href={driverDownloadHref}
                >
                  Download Driver App (v{releases.driver.versionName}){" "}
                  <Download aria-hidden="true" size={17} />
                </a>
              </div>
              <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  <Smartphone aria-hidden="true" size={14} />
                  Latest Android release v{releases.rider.versionName} ({releases.rider.sizeLabel})
                </span>
                <span>·</span>
                <span>Turn-by-turn map &amp; 5-language voice navigation</span>
              </p>
            </div>

            <div className="relative mx-auto w-full max-w-xl">
              <div
                aria-hidden="true"
                className="absolute -inset-4 rounded-[2.5rem] bg-[#ead5d1] blur-2xl"
              />
              <div className="relative overflow-hidden rounded-[2rem] bg-[#800000] p-5 text-white shadow-2xl shadow-[#4d0000]/20 sm:p-7">
                <div className="mb-7 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.18em] text-white/65">
                      Move with TagRide
                    </p>
                    <h2 className="mt-1 text-xl font-semibold sm:text-2xl">
                      Choose your journey
                    </h2>
                  </div>
                  <div className="grid size-12 place-items-center rounded-2xl bg-white/10">
                    <MapPin aria-hidden="true" size={23} />
                  </div>
                </div>
                <div className="space-y-3">
                  <JourneyCard
                    description="A clear fare before you request, with trip updates along the way."
                    image="/car.png"
                    imageAlt="TagRide passenger car"
                    label="Passenger rides"
                    tag="Ride"
                  />
                  <JourneyCard
                    description="Motorcycle couriers for small parcels up to 10 kg."
                    image="/bike.webp"
                    imageAlt="Motorcycle courier for small-parcel delivery"
                    label="Parcel delivery"
                    tag="Send"
                  />
                </div>
                <div className="mt-6 flex items-center gap-3 rounded-2xl border border-white/15 bg-black/10 p-4">
                  <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10">
                    <ShieldCheck aria-hidden="true" size={20} />
                  </div>
                  <p className="text-xs leading-5 text-white/80 sm:text-sm">
                    Ride pickup verification and delivery handoff codes help
                    make each step clear.
                  </p>
                </div>
                <div aria-hidden="true" className="absolute -bottom-16 -right-10 size-40 rounded-full border border-white/10" />
                <div aria-hidden="true" className="absolute -bottom-8 -right-2 size-24 rounded-full border border-white/10" />
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20" id="services">
          <SectionHeading
            eyebrow="Two services, one familiar experience"
            title="A ride for you. A courier for your parcel."
            description="Choose the service that fits the moment. Motorcycles are for small-cargo delivery, not passenger rides."
          />
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <ServiceCard
              description="Plan a passenger trip, review the fare estimate, then follow the ride status from request to arrival."
              icon={CarFront}
              image="/car.png"
              items={["Fare estimate before requesting", "Trip status and driver details", "Pickup verification"]}
              link="/login"
              linkLabel="Open rider sign in"
              title="Passenger rides"
            />
            <ServiceCard
              description="Send everyday small parcels with a motorcycle courier and clear pickup and recipient handoff steps."
              icon={PackageCheck}
              image="/bike.webp"
              items={["Parcels up to 10 kg", "Recipient contact details", "Separate pickup and handoff codes"]}
              link="#how-it-works"
              linkLabel="See how delivery works"
              title="Small-parcel delivery"
            />
          </div>
        </section>

        <section className="bg-[#f8f6f5] py-16 sm:py-20" id="how-it-works">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <SectionHeading
              eyebrow="Simple by design"
              title="From request to arrival, know what happens next."
              description="Clear steps keep passengers, senders, and drivers on the same page."
            />
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              <StepCard
                number="01"
                title="Choose a service"
                description="Select a passenger ride or a small-parcel delivery in the TagRide app."
              />
              <StepCard
                number="02"
                title="Review the details"
                description="Confirm your locations and request details before submitting."
              />
              <StepCard
                number="03"
                title="Follow progress"
                description="Check status updates and use the right verification step at pickup or handoff."
              />
            </div>
            <p className="mt-6 text-sm leading-6 text-slate-500">
              Parcel delivery is currently supported in the TagRide Android
              app. Service availability depends on configured coverage.
            </p>
          </div>
        </section>

        <section className="bg-[#faf7f2] py-16 sm:py-20" id="download">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
              <SectionHeading
                eyebrow="TagRide for Android"
                title="Your next journey starts with the app."
                description="Download the Rider app to request a trip, or the Driver app to manage your driving activity."
              />
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <ShieldCheck aria-hidden="true" className="shrink-0 text-[#800000]" size={20} />
                Verified Android installation files
              </p>
            </div>
            <div className="mt-10 grid gap-5 md:grid-cols-2">
              <AppDownloadCard
                appIcon="/tagride-rider-icon.png"
                description="Book a ride, follow the live road route with turn-by-turn directions, and use voice commands in English, Pidgin, Yoruba, Hausa, or Igbo."
                downloadFilename={`tagride-rider-v${releases.rider.versionName}.apk`}
                href={riderDownloadHref}
                image="/rider-app.webp"
                imageAlt="White passenger car on a city road"
                label="For passengers"
                releaseNotes={releases.rider.releaseNotes}
                sha256={releases.rider.sha256}
                sizeLabel={releases.rider.sizeLabel}
                title="TagRide Rider"
                versionName={releases.rider.versionName}
              />
              <AppDownloadCard
                appIcon="/tagride-driver-icon.png"
                description="Pay ₦6,000 Fixed Daily Pass and keep 100% of every fare. Includes demand heat map, night mode, turn-by-turn route HUD, and hands-free voice controls."
                downloadFilename={`tagride-driver-v${releases.driver.versionName}.apk`}
                href={driverDownloadHref}
                image="/driver-app.webp"
                imageAlt="Professional TagRide driver beside his vehicle"
                label="For drivers"
                releaseNotes={releases.driver.releaseNotes}
                sha256={releases.driver.sha256}
                sizeLabel={releases.driver.sizeLabel}
                title="TagRide Driver"
                versionName={releases.driver.versionName}
              />
            </div>
            <p className="mt-6 max-w-3xl text-sm leading-6 text-slate-600">
              These early-access Android builds are provided as APK files. Your
              phone may ask you to allow app installations from your browser.
            </p>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[.8fr_1.2fr] lg:items-center" id="safety">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#800000]">
              Clear steps matter
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Know where your journey stands.
            </h2>
            <p className="mt-4 max-w-xl text-base leading-7 text-slate-600">
              TagRide keeps the important details visible, from the ride
              request to pickup verification and parcel handoff.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FeatureCard
              description="Review ride details and status updates as your trip progresses."
              icon={MapPin}
              title="Trip visibility"
            />
            <FeatureCard
              description="Use a pickup OTP for passenger rides and separate codes for parcel handoffs."
              icon={ShieldCheck}
              title="Verification steps"
            />
            <FeatureCard
              description="Review the fare estimate before you submit a passenger ride request."
              icon={Check}
              title="Know before you request"
            />
            <FeatureCard
              description="Motorcycle delivery is designed for small parcels, with a 10 kg maximum."
              icon={PackageCheck}
              title="Right-sized delivery"
            />
          </div>
        </section>

        <section className="bg-[#800000] text-white" id="drivers">
          <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-14 sm:px-8 sm:py-16 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/65">
                Drive with TagRide
              </p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
                Pay ₦6,000 for the day. Keep 100% of your fares.
              </h2>
              <p className="mt-3 text-sm leading-6 text-white/80 sm:text-base">
                Zero per-trip commission. Pay one flat Daily Pass only on the
                days you work, try your first day free, and keep every naira
                riders pay you.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:flex-wrap">
              <a
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#800000] transition hover:bg-[#f8eeec]"
                download={`tagride-driver-v${releases.driver.versionName}.apk`}
                href={driverDownloadHref}
              >
                Download Driver App v{releases.driver.versionName}{" "}
                <Download aria-hidden="true" size={17} />
              </a>
              <Link
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/50 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                to="/driver/signup"
              >
                Become a driver <ArrowRight aria-hidden="true" size={17} />
              </Link>
              <Link
                className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/30 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
                to="/driver/login"
              >
                Driver sign in
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <SectionHeading
            eyebrow="A few helpful details"
            title="Good to know"
            description="A straightforward overview of how TagRide services are organized."
          />
          <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
            <details className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900">
                Are motorcycles used for passenger rides?
                <span className="text-xl text-[#800000] transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
                No. Motorcycles are used for small-cargo delivery. Passenger
                rides and parcel deliveries are separate services.
              </p>
            </details>
            <details className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900">
                What can I send with a motorcycle courier?
                <span className="text-xl text-[#800000] transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
                The delivery flow is intended for ordinary, permitted small
                parcels up to 10 kg. Restricted and prohibited items cannot be
                sent.
              </p>
            </details>
            <details className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900">
                Where can I use TagRide?
                <span className="text-xl text-[#800000] transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
                Service availability depends on the active coverage area.
                Check availability in the app before planning a trip or
                delivery.
              </p>
            </details>
          </div>
        </section>
      </main>

      <footer className="bg-slate-950 text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.3fr_.7fr]">
          <div>
            <img alt="TagRide" className="h-9 w-auto brightness-0 invert" src="/tagride-logo.png" />
            <p className="mt-4 max-w-md text-sm leading-6 text-white/65">
              Passenger rides and small-parcel delivery, with clear steps from
              request to arrival.
            </p>
          </div>
          <div className="flex flex-col gap-3 text-sm md:items-end">
            <a
              className="text-white/85 transition hover:text-white"
              download={`tagride-rider-v${releases.rider.versionName}.apk`}
              href={riderDownloadHref}
            >
              Download Rider APK (v{releases.rider.versionName})
            </a>
            <a
              className="text-white/85 transition hover:text-white"
              download={`tagride-driver-v${releases.driver.versionName}.apk`}
              href={driverDownloadHref}
            >
              Download Driver APK (v{releases.driver.versionName})
            </a>
            <Link className="text-white/75 transition hover:text-white" to="/login">
              Rider sign in
            </Link>
            <Link className="text-white/75 transition hover:text-white" to="/driver/login">
              Driver sign in
            </Link>
            <Link className="text-white/75 transition hover:text-white" to="/office/login">
              Staff portal
            </Link>
          </div>
          <p className="border-t border-white/15 pt-5 text-xs text-white/50 md:col-span-2">
            © {new Date().getFullYear()} TagRide. Service availability depends
            on coverage and local operations.
          </p>
        </div>
      </footer>
    </div>
  );
}

function JourneyCard({ description, image, imageAlt, label, tag }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-3 text-slate-900 sm:gap-4 sm:p-4">
      <div className="grid h-[76px] w-[92px] shrink-0 place-items-center overflow-hidden rounded-xl bg-[#f7ecea] sm:h-[82px] sm:w-[104px]">
        <img alt={imageAlt} className="h-full w-full object-contain p-1" src={image} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">{label}</h3>
          <span className="rounded-full bg-[#f7ecea] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#800000]">
            {tag}
          </span>
        </div>
        <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
      </div>
    </div>
  );
}

function SectionHeading({ description, eyebrow, title }) {
  return (
    <div className="max-w-2xl">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#800000]">
        {eyebrow}
      </p>
      <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-slate-950 sm:text-4xl">
        {title}
      </h2>
      <p className="mt-4 text-sm leading-6 text-slate-600 sm:text-base sm:leading-7">
        {description}
      </p>
    </div>
  );
}

function ServiceCard({ description, icon: Icon, image, items, link, linkLabel, title }) {
  const actionClass =
    "mt-7 inline-flex items-center gap-2 self-start text-sm font-semibold text-[#800000] transition hover:gap-3";

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="flex h-48 items-center justify-center bg-[#f8f2f0] px-8 py-4 sm:h-56">
        <img alt="" aria-hidden="true" className="h-full w-full object-contain" loading="lazy" src={image} />
      </div>
      <div className="flex flex-1 flex-col p-6 sm:p-8">
      <div className="grid size-12 place-items-center rounded-2xl bg-[#f7ecea] text-[#800000]">
        <Icon aria-hidden="true" size={24} />
      </div>
      <h3 className="mt-5 text-xl font-semibold text-slate-950">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
      <ul className="mt-5 space-y-3">
        {items.map((item) => (
          <li className="flex items-start gap-2.5 text-sm text-slate-700" key={item}>
            <Check aria-hidden="true" className="mt-0.5 shrink-0 text-[#800000]" size={16} />
            {item}
          </li>
        ))}
      </ul>
      {link.startsWith("#") ? (
        <a className={actionClass} href={link}>
          {linkLabel} <ArrowRight aria-hidden="true" size={16} />
        </a>
      ) : (
        <Link className={actionClass} to={link}>
          {linkLabel} <ArrowRight aria-hidden="true" size={16} />
        </Link>
      )}
      </div>
    </article>
  );
}

function AppDownloadCard({
  appIcon,
  description,
  downloadFilename,
  href,
  image,
  imageAlt,
  label,
  releaseNotes,
  sha256,
  sizeLabel,
  title,
  versionName,
}) {
  return (
    <article className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="relative aspect-[16/9] overflow-hidden bg-[#2b080f]">
        <img
          alt={imageAlt}
          className="h-full w-full object-cover"
          loading="lazy"
          src={image}
        />
        <span className="absolute left-5 top-5 rounded-full bg-[#5a0e1a]/95 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-white">
          {label}
        </span>
        <span className="absolute right-5 top-5 rounded-full bg-emerald-600/95 px-3 py-1.5 text-xs font-bold text-white shadow">
          v{versionName} Latest
        </span>
      </div>
      <div className="flex flex-1 flex-col p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {appIcon && (
              <img
                src={appIcon}
                alt={`${title} app icon`}
                className="h-12 w-12 shrink-0 rounded-2xl shadow-md"
              />
            )}
            <h3 className="text-2xl font-semibold tracking-tight text-slate-950">{title}</h3>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            Android 7.0+ · {sizeLabel}
          </span>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-600">{description}</p>
        {releaseNotes && (
          <div className="mt-4 rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-3.5 text-xs leading-5 text-emerald-950">
            <span className="font-bold uppercase tracking-wider text-emerald-800">
              What&apos;s new in v{versionName}:{" "}
            </span>
            {releaseNotes}
          </div>
        )}
        <div className="mt-6">
          <a
            aria-label={`Download ${title} v${versionName} for Android`}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#5a0e1a] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-[#5a0e1a]/15 transition hover:bg-[#3d0912] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5a0e1a] sm:w-auto"
            download={downloadFilename}
            href={href}
          >
            Download {title} v{versionName} <Download aria-hidden="true" size={17} />
          </a>
          <p className="mt-3 text-xs text-slate-500">
            Signed APK · Verified SHA-256:{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
              {sha256 ? `${sha256.slice(0, 14)}…` : "verified"}
            </code>
          </p>
        </div>
      </div>
    </article>
  );
}

function StepCard({ description, number, title }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-6">
      <p className="text-sm font-bold tracking-widest text-[#800000]">{number}</p>
      <h3 className="mt-5 text-lg font-semibold text-slate-950">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
    </article>
  );
}

function FeatureCard({ description, icon: Icon, title }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="grid size-10 place-items-center rounded-xl bg-[#f7ecea] text-[#800000]">
        <Icon aria-hidden="true" size={19} />
      </div>
      <h3 className="mt-4 font-semibold text-slate-950">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
    </article>
  );
}

export default PublicWebsite;
