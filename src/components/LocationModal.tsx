import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Crosshair,
  MapPin,
  Phone,
  Search,
  X,
} from 'lucide-react';
import {
  checkDeliveryCoverage,
  getAreasForCity,
  getAvailableCities,
  isValidLocationSelection,
  isValidPakistaniCity,
  matchCoordinatesToLocation,
  normalizeAreaKey,
  resolveBranchZones,
} from '../lib/locationCoverage';
import { formatCurrency } from '../lib/pricing';
import type { Branch, SelectedLocation } from '../types/restaurant';

interface LocationModalProps {
  open: boolean;
  canDismiss: boolean;
  brandName?: string;
  currencySymbol?: string;
  branches: Branch[];
  currentLocation: SelectedLocation | null;
  onConfirm: (location: SelectedLocation) => void;
  onClose: () => void;
}

export function LocationModal({
  open,
  canDismiss,
  brandName,
  currencySymbol = 'Rs.',
  branches,
  currentLocation,
  onConfirm,
  onClose,
}: LocationModalProps) {
  const availableCities = useMemo(() => getAvailableCities(branches), [branches]);

  const initialCity = useMemo(() => {
    if (!currentLocation?.displayCity) return '';
    return (
      availableCities.find(
        (c) => c.toLowerCase() === currentLocation.displayCity.trim().toLowerCase(),
      ) ?? ''
    );
  }, [currentLocation, availableCities]);

  const initialArea = useMemo(() => {
    if (!initialCity || !currentLocation?.displayArea) return '';
    const cityAreas = getAreasForCity(initialCity, branches);
    const targetKey = normalizeAreaKey(currentLocation.displayArea);
    return cityAreas.find((a) => normalizeAreaKey(a) === targetKey) ?? '';
  }, [initialCity, currentLocation, branches]);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [citySearch, setCitySearch] = useState(initialCity);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedCity, setSelectedCity] = useState(initialCity);

  const [areaSearch, setAreaSearch] = useState('');
  const [selectedArea, setSelectedArea] = useState(initialArea);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [gpsCoords, setGpsCoords] = useState<
    { lat: number; lng: number } | undefined
  >(currentLocation?.coords);
  const [usedGps, setUsedGps] = useState(Boolean(currentLocation?.usedGps));

  const filteredCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return availableCities;
    return availableCities.filter((c) => c.toLowerCase().includes(q));
  }, [citySearch, availableCities]);

  const availableAreas = useMemo(() => {
    if (!selectedCity || !isValidPakistaniCity(selectedCity, branches)) return [];
    return getAreasForCity(selectedCity, branches);
  }, [selectedCity, branches]);

  const filteredAreas = useMemo(() => {
    const q = areaSearch.trim().toLowerCase();
    if (!q) return availableAreas;
    return availableAreas.filter((a) => a.toLowerCase().includes(q));
  }, [availableAreas, areaSearch]);

  const coverage = useMemo(
    () =>
      checkDeliveryCoverage(selectedCity, selectedArea, branches, gpsCoords),
    [selectedCity, selectedArea, branches, gpsCoords],
  );

  // Keep selected city/area synchronized if admin disables or removes them while modal is open
  useEffect(() => {
    if (!selectedCity) return;
    const matchedCity = availableCities.find(
      (c) => c.toLowerCase() === selectedCity.trim().toLowerCase(),
    );
    if (!matchedCity) {
      setSelectedCity('');
      setCitySearch('');
      setSelectedArea('');
      setAreaSearch('');
      setStep(1);
      return;
    }
    if (matchedCity !== selectedCity) {
      setSelectedCity(matchedCity);
      setCitySearch(matchedCity);
    }
    if (!selectedArea) return;
    const targetAreaKey = normalizeAreaKey(selectedArea);
    const matchedArea = availableAreas.find(
      (a) => normalizeAreaKey(a) === targetAreaKey,
    );
    if (!matchedArea) {
      setSelectedArea('');
      if (step === 3) setStep(2);
    } else if (matchedArea !== selectedArea) {
      setSelectedArea(matchedArea);
    }
  }, [availableCities, availableAreas, selectedCity, selectedArea, step]);

  if (!open) return null;

  const handleSelectCity = (city: string) => {
    setSelectedCity(city);
    setCitySearch(city);
    setDropdownOpen(false);
    setSelectedArea('');
    setAreaSearch('');
    setGpsError('');
  };

  const handleUseCurrentLocation = () => {
    setGpsError('');
    if (!('geolocation' in navigator)) {
      setGpsError(
        'Location services are unavailable in this browser. Please select your city and area from the list.',
      );
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const matched = matchCoordinatesToLocation(latitude, longitude, branches);
        setGpsLoading(false);

        if (!matched || !isValidPakistaniCity(matched.city, branches)) {
          setGpsError(
            'Your current GPS location is outside our active delivery cities. Please choose a city from the list below.',
          );
          return;
        }

        const cityAreas = getAreasForCity(matched.city, branches);
        const matchedAreaKey = normalizeAreaKey(matched.area);
        const validArea =
          cityAreas.find((a) => normalizeAreaKey(a) === matchedAreaKey) ?? '';

        setGpsCoords({ lat: latitude, lng: longitude });
        setUsedGps(true);
        setSelectedCity(matched.city);
        setCitySearch(matched.city);
        setSelectedArea(validArea);

        if (validArea) {
          setStep(3);
        } else {
          setStep(2);
        }
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location permission was denied. Please choose your city and area from the list below.',
          );
        } else {
          setGpsError(
            'Could not determine your GPS coordinates. Please select your city and area from the list below.',
          );
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  };

  const canProceedStep1 =
    Boolean(selectedCity) && isValidPakistaniCity(selectedCity, branches);

  const canProceedStep2 =
    Boolean(selectedArea) &&
    isValidLocationSelection(selectedCity, selectedArea, branches);

  const handleConfirmLocation = () => {
    if (!isValidLocationSelection(selectedCity, selectedArea, branches)) return;
    onConfirm({
      city: selectedCity,
      area: selectedArea,
      displayCity: selectedCity,
      displayArea: selectedArea,
      usedGps,
      coords: gpsCoords,
      confirmedAtMs: Date.now(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-modal-heading"
    >
      <div
        className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm"
        onClick={canDismiss ? onClose : undefined}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-xl bg-white text-zinc-950 rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden my-auto"
      >
        {/* Modal Header */}
        <div className="bg-zinc-950 text-white px-6 sm:px-8 py-6 border-b border-zinc-800 flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans">
              {brandName || 'Pizza House'} Delivery Check
            </p>
            <h2
              id="location-modal-heading"
              className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight"
            >
              Where are you ordering from?
            </h2>
          </div>

          {canDismiss && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close location selector"
              className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-600 transition-colors shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Step Indicator */}
        <div className="px-6 sm:px-8 py-3.5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between text-xs font-medium">
          {[
            { num: 1 as const, label: '01. Select City' },
            { num: 2 as const, label: '02. Select Area' },
            { num: 3 as const, label: '03. Confirm' },
          ].map((item) => {
            const active = step === item.num;
            const completed = step > item.num;
            return (
              <button
                key={item.num}
                type="button"
                disabled={item.num > step && !(item.num === 2 && canProceedStep1)}
                onClick={() => {
                  if (item.num <= step) setStep(item.num);
                }}
                className={`py-1 transition-colors whitespace-nowrap ${
                  active
                    ? 'text-red-700 font-semibold'
                    : completed
                      ? 'text-zinc-950 hover:text-red-700'
                      : 'text-zinc-400 cursor-default'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Step Body */}
        <div className="p-6 sm:p-8">
          <AnimatePresence mode="wait">
            {/* STEP 1: SELECT CITY */}
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                transition={{ duration: 0.18 }}
                className="space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-sm text-zinc-600">
                    Choose your city to check nearby oven coverage and menu
                    availability.
                  </p>
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={gpsLoading}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2 border border-zinc-300 hover:border-red-600 hover:text-red-700 text-xs font-semibold text-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                    <span>
                      {gpsLoading ? 'Locating...' : 'Use My Current Location'}
                    </span>
                  </button>
                </div>

                {gpsError && (
                  <div
                    role="alert"
                    className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2.5"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{gpsError}</span>
                  </div>
                )}

                {/* Searchable City Dropdown */}
                <div className="relative">
                  <label
                    htmlFor="city-search-input"
                    className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                  >
                    Select City
                  </label>
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="city-search-input"
                      type="text"
                      value={citySearch}
                      onFocus={() => setDropdownOpen(true)}
                      onChange={(e) => {
                        setCitySearch(e.target.value);
                        setDropdownOpen(true);
                      }}
                      placeholder="Search available city..."
                      className="w-full pl-10 pr-10 py-3 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                    />
                    <button
                      type="button"
                      aria-label="Toggle city dropdown"
                      onClick={() => setDropdownOpen((o) => !o)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-500 hover:text-zinc-950"
                    >
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {dropdownOpen && (
                    <ul
                      role="listbox"
                      aria-label="Available delivery cities"
                      className="mt-1.5 max-h-52 overflow-y-auto bg-white border border-zinc-200 rounded-xl shadow-lg divide-y divide-zinc-100"
                    >
                      {filteredCities.length === 0 ? (
                        <li className="px-4 py-3 text-xs text-zinc-500">
                          {availableCities.length === 0
                            ? 'No active delivery cities are currently available. Please check back shortly.'
                            : 'No matching delivery city found. Clear search to view available cities.'}
                        </li>
                      ) : (
                        filteredCities.map((city) => {
                          const isSelected = selectedCity === city;
                          return (
                            <li key={city}>
                              <button
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => handleSelectCity(city)}
                                className={`w-full text-left px-4 py-3 text-sm flex items-center justify-between transition-colors ${
                                  isSelected
                                    ? 'bg-red-50 text-red-800 font-semibold'
                                    : 'text-zinc-800 hover:bg-zinc-50'
                                }`}
                              >
                                <span>{city}</span>
                                {isSelected && (
                                  <CheckCircle2
                                    className="w-4 h-4 text-red-600"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            </li>
                          );
                        })
                      )}
                    </ul>
                  )}
                </div>

                {/* Quick City Grid */}
                {availableCities.length === 0 ? (
                  <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-800">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
                    <span>
                      Sorry! Delivery is currently unavailable because no active
                      branches with delivery areas are enabled right now.
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    {availableCities.map((city) => {
                      const active = selectedCity === city;
                      return (
                        <button
                          key={city}
                          type="button"
                          onClick={() => handleSelectCity(city)}
                          className={`px-3.5 py-2.5 rounded-lg border text-sm font-medium text-left transition-colors min-h-[44px] ${
                            active
                              ? 'border-red-600 bg-red-600 text-white'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-zinc-400'
                          }`}
                        >
                          {city}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="pt-3 flex justify-end">
                  <button
                    type="button"
                    disabled={!canProceedStep1}
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-zinc-950 hover:bg-red-700 disabled:bg-zinc-300 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                  >
                    <span>Continue to Area</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 2: SELECT AREA */}
            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-zinc-500">Selected City</p>
                    <p className="text-base font-semibold text-zinc-950">
                      {selectedCity}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:text-red-800"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Change City</span>
                  </button>
                </div>

                <div className="relative">
                  <Search
                    className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={areaSearch}
                    onChange={(e) => setAreaSearch(e.target.value)}
                    placeholder={`Search area in ${selectedCity}...`}
                    aria-label={`Search area in ${selectedCity}`}
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                  {filteredAreas.length === 0 ? (
                    <div className="sm:col-span-2 p-4 border border-zinc-200 rounded-lg text-center space-y-1.5">
                      <p className="text-xs text-zinc-600">
                        {availableAreas.length === 0
                          ? `No areas are currently configured for ${selectedCity}.`
                          : `No supported area in ${selectedCity} matched "${areaSearch}".`}
                      </p>
                      {areaSearch && (
                        <button
                          type="button"
                          onClick={() => setAreaSearch('')}
                          className="text-xs font-semibold text-red-700 underline"
                        >
                          Show all {selectedCity} areas
                        </button>
                      )}
                    </div>
                  ) : (
                    filteredAreas.map((area) => {
                      const active = selectedArea === area;
                      return (
                        <button
                          key={area}
                          type="button"
                          onClick={() => setSelectedArea(area)}
                          className={`px-4 py-3 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 min-h-[44px] ${
                            active
                              ? 'border-red-600 bg-red-600 text-white'
                              : 'border-zinc-200 bg-white hover:border-zinc-400 text-zinc-900'
                          }`}
                        >
                          <span className="text-sm font-medium">{area}</span>
                          <MapPin
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-white' : 'text-zinc-400'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="pt-3 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-4 py-2.5 border border-zinc-300 hover:border-zinc-950 text-zinc-800 text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={!canProceedStep2}
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-zinc-950 hover:bg-red-700 disabled:bg-zinc-300 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                  >
                    <span>Check Coverage</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 3: CONFIRM LOCATION & COVERAGE */}
            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-5"
              >
                <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <MapPin
                      className="w-5 h-5 text-red-600 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs text-zinc-500">Selected Location</p>
                      <p className="font-display text-lg font-semibold text-zinc-950">
                        {selectedArea}, {selectedCity}
                      </p>
                      {usedGps && gpsCoords && (
                        <p className="font-mono text-[11px] text-zinc-500 mt-0.5">
                          GPS: {gpsCoords.lat.toFixed(4)}, {gpsCoords.lng.toFixed(4)}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-xs font-semibold text-red-700 hover:text-red-800 whitespace-nowrap"
                  >
                    Edit Area
                  </button>
                </div>

                {/* Delivery Availability Verification */}
                {coverage.isCovered ? (
                  <div className="space-y-3">
                    <div className="p-4 bg-zinc-950 text-white rounded-xl flex items-start gap-3">
                      <CheckCircle2
                        className="w-5 h-5 text-red-500 mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-white">
                          Delivery Available &middot; Est.{' '}
                          <span className="font-mono tabular-nums">
                            {coverage.estimatedMinutes} min
                          </span>
                        </p>
                        <p className="text-xs text-zinc-300 mt-0.5">
                          {coverage.matchingBranches.length}{' '}
                          {coverage.matchingBranches.length === 1
                            ? 'branch delivers'
                            : 'branches deliver'}{' '}
                          hot wood-fired pizza to {selectedArea}.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                      {coverage.matchingBranches.map((branch, index) => {
                        const selectedAreaKey = normalizeAreaKey(selectedArea);
                        const matchedZone = resolveBranchZones(branch).find(
                          (z) =>
                            z.enabled !== false &&
                            normalizeAreaKey(z.name) === selectedAreaKey,
                        );
                        return (
                          <div
                            key={branch.id}
                            className={`p-3.5 border rounded-lg bg-white space-y-1 ${
                              index === 0 ? 'border-red-600' : 'border-zinc-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-zinc-950">
                                {branch.name}
                                {index === 0 ? ' (Recommended)' : ''}
                              </p>
                              <span className="font-mono tabular-nums text-xs text-red-700 font-semibold">
                                {matchedZone
                                  ? `${
                                      matchedZone.deliveryFee === 0
                                        ? 'Free'
                                        : formatCurrency(matchedZone.deliveryFee, currencySymbol)
                                    } · `
                                  : ''}
                                ~{branch.estimatedDeliveryMins} min
                              </span>
                            </div>
                            <p className="text-xs text-zinc-600">{branch.address}</p>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 pt-1">
                              <span className="inline-flex items-center gap-1">
                                <Phone className="w-3 h-3" aria-hidden="true" />
                                {branch.phone}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" aria-hidden="true" />
                                {branch.hours}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-2.5">
                    <div className="flex items-start gap-3">
                      <AlertTriangle
                        className="w-5 h-5 text-red-700 mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-red-900">
                          Sorry! We currently don&apos;t deliver to your selected location.
                        </p>
                        <p className="text-xs text-red-800 leading-relaxed mt-1">
                          None of our active branches cover{' '}
                          <strong>
                            {selectedArea}, {selectedCity}
                          </strong>
                          . You can still confirm to browse the menu or pick up in-store,
                          or choose another area.
                        </p>
                      </div>
                    </div>

                    {coverage.cityBranches.length > 0 && (
                      <div className="pt-2 border-t border-red-200/80 text-xs text-red-900">
                        <p className="font-semibold mb-1">
                          Pickup kitchens in {selectedCity}:
                        </p>
                        {coverage.cityBranches.map((b) => (
                          <p key={b.id} className="text-red-800">
                            {b.name} &mdash; {b.address}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="px-4 py-3 border border-zinc-300 hover:border-zinc-950 text-zinc-800 text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={
                      !coverage.isCovered ||
                      !isValidLocationSelection(selectedCity, selectedArea, branches)
                    }
                    onClick={handleConfirmLocation}
                    className="flex-1 sm:flex-initial px-7 py-3 bg-red-600 hover:bg-red-700 disabled:bg-zinc-300 disabled:text-zinc-500 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                  >
                    Confirm Location
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
