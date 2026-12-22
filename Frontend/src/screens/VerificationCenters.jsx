import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  MapPin,
  Search,
  ShieldCheck,
} from "lucide-react";

const NIGERIAN_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "Federal Capital Territory",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
];

const ACCREDITED_CENTERS = [
  {
    id: "demo-ikeja",
    name: "TagRide demo verification centre",
    address: "1 Demo Avenue, Sample District",
    city: "Ikeja",
    state: "Lagos",
    isDemo: true,
  },
];

function VerificationCenters() {
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [search, setSearch] = useState(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Accredited Verification Centres | TagRide";
    return () => {
      document.title = previousTitle;
    };
  }, []);

  const matchingCenters =
    search === null
      ? []
      : ACCREDITED_CENTERS.filter(
          (center) =>
            center.city.toLowerCase() === search.city.toLowerCase() &&
            center.state === search.state
        );

  const submitSearch = (event) => {
    event.preventDefault();
    if (!city.trim() || !state) return;
    setSearch({ city: city.trim(), state });
  };

  return (
    <div className="min-h-dvh bg-[#faf8f7] text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link aria-label="TagRide home" to="/">
            <img alt="TagRide" className="h-9 w-auto" src="/tagride-logo.png" />
          </Link>
          <Link
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 transition hover:text-[#800000]"
            to="/driver/signup"
          >
            <ArrowLeft aria-hidden="true" size={16} />
            Driver registration
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-16">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#800000]">
            Driver verification
          </p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
            Find an accredited centre
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base sm:leading-7">
            Choose a city and state to find a TagRide centre for vehicle
            inspection, driver identity checks, and in-person biometric
            registration.
          </p>
        </div>

        <div
          className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950 sm:p-5"
          role="alert"
        >
          <strong>Demo only — not a real location.</strong> The Ikeja address
          below is fictional for testing the directory. Do not travel to it or
          use it for directions. Replace it with an approved centre before
          launch.
        </div>

        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:mt-10 sm:p-8">
          <form
            className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end"
            onSubmit={submitSearch}
          >
            <label className="block text-sm font-medium text-slate-700">
              City
              <input
                autoComplete="address-level2"
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                onChange={(event) => setCity(event.target.value)}
                placeholder="Enter city"
                required
                value={city}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              State
              <select
                autoComplete="address-level1"
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                onChange={(event) => setState(event.target.value)}
                required
                value={state}
              >
                <option disabled value="">
                  Select state
                </option>
                {NIGERIAN_STATES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#800000] px-5 text-sm font-semibold text-white transition hover:bg-[#650000] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!city.trim() || !state}
              type="submit"
            >
              <Search aria-hidden="true" size={17} />
              Search
            </button>
          </form>

          <div aria-live="polite" className="mt-8 border-t border-slate-200 pt-7">
            {search === null ? (
              <div className="rounded-2xl bg-slate-50 px-5 py-8 text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#f7ecea] text-[#800000]">
                  <MapPin aria-hidden="true" size={23} />
                </span>
                <h2 className="mt-4 font-semibold">Choose your preferred location</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
                  Accredited centres will be shown here once listings are
                  available for your selected city and state.
                </p>
              </div>
            ) : matchingCenters.length > 0 ? (
              <div>
                <h2 className="mb-4 text-lg font-semibold">
                  Directory results for {search.city}, {search.state}
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  {matchingCenters.map((center) => (
                    <CenterCard center={center} key={center.id} />
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-6 sm:px-6">
                <div className="flex items-start gap-3">
                  <Building2
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-amber-800"
                    size={21}
                  />
                  <div>
                    <h2 className="font-semibold text-amber-950">
                      Centre listings are being prepared
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-amber-900">
                      There are no accredited centres listed for {search.city},{" "}
                      {search.state} yet. Please check again later and do not
                      travel to an unconfirmed address.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="mt-6 grid gap-4 rounded-3xl bg-[#800000] p-5 text-white sm:grid-cols-[auto_1fr] sm:items-start sm:p-7">
          <span className="grid size-11 place-items-center rounded-xl bg-white/10">
            <ShieldCheck aria-hidden="true" size={21} />
          </span>
          <div>
            <h2 className="font-semibold">What to expect at the centre</h2>
            <p className="mt-2 text-sm leading-6 text-white/75">
              Bring your registered vehicle and original identity, driver, and
              vehicle documents. Biometric registration is done in person only
              after the centre explains the method and obtains your explicit
              consent. The app does not collect biometric samples.
            </p>
            <Link
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white"
              to="/driver/signup"
            >
              Continue to driver registration <ArrowRight aria-hidden="true" size={16} />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

function CenterCard({ center }) {
  return (
    <article
      className={`rounded-2xl border p-5 ${
        center.isDemo
          ? "border-amber-300 bg-amber-50"
          : "border-slate-200"
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f7ecea] text-[#800000]">
          <Building2 aria-hidden="true" size={20} />
        </span>
        <div>
          <h3 className="font-semibold">{center.name}</h3>
          {center.isDemo && (
            <p className="mt-1 text-xs font-bold uppercase tracking-wide text-amber-900">
              Fictional sample — do not visit
            </p>
          )}
          <p className="mt-1 text-sm leading-5 text-slate-600">
            {center.address}, {center.city}, {center.state}
          </p>
        </div>
      </div>
      {center.hours && (
        <p className="mt-4 text-sm text-slate-600">Hours: {center.hours}</p>
      )}
      {center.directionsUrl && (
        <a
          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#800000] hover:underline"
          href={center.directionsUrl}
          rel="noreferrer"
          target="_blank"
        >
          Get directions <ArrowRight aria-hidden="true" size={16} />
        </a>
      )}
    </article>
  );
}

export default VerificationCenters;
