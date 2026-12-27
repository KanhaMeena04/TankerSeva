import { useEffect, useRef, useState } from 'react';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { BottomSheetScreen } from '../../src/components/BottomSheetScreen';
import { CustomerLoginSheet } from '../../src/components/CustomerLoginSheet';
import { customerApi } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

const ICON_BY_KEY: Record<string, keyof typeof Ionicons.glyphMap> = {
  repeat: 'repeat-outline',
  layers: 'layers-outline',
  file: 'document-text-outline',
  sun: 'sunny-outline',
  shield: 'shield-checkmark-outline',
  headphones: 'headset-outline',
};

const FALLBACK_TIME_WINDOWS = [
  'Early Morning (6:00 AM - 9:00 AM)',
  'Morning (9:00 AM - 12:00 PM)',
  'Afternoon (12:00 PM - 4:00 PM)',
  'Evening (4:00 PM - 8:00 PM)',
  'Night (8:00 PM - 11:00 PM)',
];

type DropdownType = 'CITY' | 'FREQ' | 'SIZE' | 'QTY' | 'TIME' | null;

export default function MobileSocietiesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useCustomerAuthStore((s) => s.user);
  const benefitsScrollRef = useRef<ScrollView>(null);
  const scrollOffsetRef = useRef(0);
  const isUserDraggingRef = useRef(false);

  // Plan Estimator Dropdown States
  const [cityId, setCityId] = useState('');
  const [deliveriesPerWeek, setDeliveriesPerWeek] = useState(2);
  const [tankerSize, setTankerSize] = useState(10000);
  const [tankersPerDelivery, setTankersPerDelivery] = useState(2);
  const [preferredTimeWindow, setPreferredTimeWindow] = useState<string>(FALLBACK_TIME_WINDOWS[0]);
  const [activeDropdown, setActiveDropdown] = useState<DropdownType>(null);

  // Society Full Details & Authorised Signatory Form States
  const [societyName, setSocietyName] = useState('');
  const [registrationOrGstin, setRegistrationOrGstin] = useState('');
  const [totalFlatsOrUnits, setTotalFlatsOrUnits] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [localityName, setLocalityName] = useState('');
  const [pincode, setPincode] = useState('');
  const [gateInstructions, setGateInstructions] = useState('');

  const [authorisedPersonName, setAuthorisedPersonName] = useState(user?.name ?? '');
  const [authorisedDesignation, setAuthorisedDesignation] = useState('Secretary / Facility Manager');
  const [authorisedPersonMobile, setAuthorisedPersonMobile] = useState(
    (user?.mobile ?? '').replace(/^\+91/, '')
  );
  const [contactPersonName, setContactPersonName] = useState('');
  const [contactPersonMobile, setContactPersonMobile] = useState('');
  const [notes, setNotes] = useState('');
  const [loginOpen, setLoginOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [thankYouModal, setThankYouModal] = useState<{
    requestCode: string;
    societyName: string;
  } | null>(null);

  const { data: citiesRes } = useQuery({
    queryKey: ['mobile-cities'],
    queryFn: () => customerApi.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  useEffect(() => {
    if (!cityId && cities.length > 0) setCityId(cities[0].id);
  }, [cities, cityId]);

  const activeCity = cities.find((c) => c.id === cityId) ?? cities[0];

  const { data: programRes, isFetching: quoting } = useQuery({
    queryKey: ['mobile-society-program', activeCity?.id],
    queryFn: () => customerApi.societies.getProgram(activeCity?.id),
  });
  const program = programRes?.data;

  const dynamicHighlights = program?.features ?? [
    { icon: 'repeat', title: 'Recurring schedules', desc: 'Pick weekly days & slots once; deliveries repeat reliably.' },
    { icon: 'layers', title: 'Several tankers / slot', desc: 'Send 2, 3 or more tankers together to fill large sumps.' },
    { icon: 'file', title: 'Monthly GST invoice', desc: 'One consolidated GST statement listing every completed trip.' },
    { icon: 'sun', title: 'Summer priority', desc: 'Reserved society slots stay protected during peak demand.' },
  ];
  const FREQUENCY_OPTIONS = program?.deliveriesPerWeekOptions ?? [1, 2, 3, 4, 5, 6, 7];
  const TANKERS_PER_SLOT_OPTIONS = program?.tankersPerDeliveryOptions ?? [1, 2, 3, 4, 5];
  const TIME_WINDOWS = program?.timeWindows?.length ? program.timeWindows : FALLBACK_TIME_WINDOWS;
  const cityCapacities = program?.allowedCapacitiesLiters ?? [3000, 6000, 10000];

  useEffect(() => {
    const CARD_STEP = 178;
    const LOOP_WIDTH = Math.max(1, dynamicHighlights.length) * CARD_STEP;
    const timer = setInterval(() => {
      if (isUserDraggingRef.current) return;
      scrollOffsetRef.current += 1.2;
      if (scrollOffsetRef.current >= LOOP_WIDTH) {
        scrollOffsetRef.current = 0;
        benefitsScrollRef.current?.scrollTo({ x: 0, animated: false });
      } else {
        benefitsScrollRef.current?.scrollTo({ x: scrollOffsetRef.current, animated: false });
      }
    }, 24);
    return () => clearInterval(timer);
  }, [dynamicHighlights.length]);

  useEffect(() => {
    if (TIME_WINDOWS.length > 0 && !TIME_WINDOWS.includes(preferredTimeWindow)) {
      setPreferredTimeWindow(TIME_WINDOWS[0]);
    }
  }, [TIME_WINDOWS.join('|')]);

  useEffect(() => {
    if (cityCapacities.length > 0 && !cityCapacities.includes(tankerSize)) {
      setTankerSize(
        cityCapacities.includes(10000)
          ? 10000
          : cityCapacities[cityCapacities.length - 1]
      );
    }
  }, [activeCity?.id, cityCapacities.join(',')]);

  const liveRateEntry = program?.liveRatesByCapacity?.[String(tankerSize)];
  const fallbackUnitMinor = tankerSize <= 3000 ? 95000 : tankerSize <= 6000 ? 145000 : 215000;
  const unitPriceMinor = liveRateEntry?.discountedUnitMinor ?? fallbackUnitMinor;
  const monthlyTrips = deliveriesPerWeek * 4 * tankersPerDelivery;
  const estimatedMonthlyMinor = monthlyTrips * unitPriceMinor;

  // Logged-in customer's submitted society plans & approval status
  const { data: myPlansRes } = useQuery({
    queryKey: ['mobile-my-society-plans'],
    queryFn: () => customerApi.societies.listMine(),
    enabled: Boolean(user),
  });
  const myPlans = myPlansRes?.data ?? [];

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!activeCity) throw new Error('Select service city');
      if (societyName.trim().length < 2) throw new Error('Enter Society / Association name');
      if (fullAddress.trim().length < 5) throw new Error('Enter complete society address');
      if (authorisedPersonName.trim().length < 2) {
        throw new Error('Enter Authorised Person name');
      }
      const normalizeMobile = (raw: string) => {
        const last10 = raw.replace(/\D/g, '').slice(-10);
        return /^[6-9]\d{9}$/.test(last10) ? `+91${last10}` : null;
      };
      const formattedAuthMob = normalizeMobile(authorisedPersonMobile);
      if (!formattedAuthMob) {
        throw new Error('Enter valid 10-digit Authorised Person mobile (starting with 6-9)');
      }
      if (contactPersonName.trim().length < 2) {
        throw new Error('Enter Site Contact / Gate Manager name');
      }
      const formattedSiteMob = normalizeMobile(contactPersonMobile);
      if (!formattedSiteMob) {
        throw new Error('Enter valid 10-digit Site Contact mobile (starting with 6-9)');
      }

      const parsedUnits = Number(totalFlatsOrUnits.replace(/\D/g, ''));

      return customerApi.societies.createRequest({
        cityId: activeCity.id,
        societyName: societyName.trim(),
        registrationOrGstin: registrationOrGstin.trim() || undefined,
        totalFlatsOrUnits:
          Number.isFinite(parsedUnits) && parsedUnits > 0 ? Math.round(parsedUnits) : undefined,
        fullAddress: fullAddress.trim(),
        localityName: localityName.trim() || undefined,
        pincode: pincode.replace(/\D/g, '').trim() || undefined,
        gateInstructions: gateInstructions.trim() || undefined,
        authorisedPersonName: authorisedPersonName.trim(),
        authorisedDesignation: authorisedDesignation.trim() || undefined,
        authorisedPersonMobile: formattedAuthMob,
        contactPersonName: contactPersonName.trim(),
        contactPersonMobile: formattedSiteMob,
        deliveriesPerWeek,
        capacityLiters: tankerSize,
        tankersPerDelivery,
        preferredTimeWindow,
        estimatedMonthlyMinor,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['mobile-my-society-plans'] });
      const submittedName = societyName.trim() || res.data.societyName;
      setThankYouModal({
        requestCode: res.data.requestCode,
        societyName: submittedName,
      });
      setAttemptedSubmit(false);
      setFormError(null);
      setSocietyName('');
      setFullAddress('');
      setNotes('');
    },
    onError: (err) => {
      const msg = (err as Error).message || 'Unable to submit request. Please check your details.';
      setFormError(msg);
      Alert.alert('Society Request', msg);
    },
  });

  return (
    <BottomSheetScreen
      title="Societies & Bulk Plans"
      subtitle="Priority Association Supply · Admin Approved"
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
    >
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >

        {/* Dynamic Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroPill}>
            <Ionicons name="business-outline" size={13} color={COLORS.primary} />
            <Text style={styles.heroPillText}>
              {program?.heroBadge || 'Apartments, Gated Communities & Associations'}
            </Text>
          </View>
          <Text style={styles.heroTitle}>
            {program?.heroTitle || 'Built for facility managers & societies'}
          </Text>
          <Text style={styles.heroSub}>
            {program?.heroSubtitle ||
              'Recurring priority water slots, multiple tankers per delivery, Gate PIN entry control, and one consolidated monthly GST invoice.'}
          </Text>
        </View>

        {/* Quick Single-Tanker Booking (Instant or Schedule without monthly plan) */}
        <View style={styles.quickBookRow}>
          <Pressable
            style={styles.quickBookCard}
            onPress={() =>
              router.push(
                `/booking/new?type=INSTANT&capacity=${tankerSize}${activeCity?.id ? `&cityId=${activeCity.id}` : ''}`
              )
            }
          >
            <View style={[styles.quickBookIcon, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="flash" size={20} color="#D97706" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.quickBookTitle}>Instant Booking</Text>
              <Text style={styles.quickBookSub}>Get a tanker ASAP</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
          </Pressable>

          <Pressable
            style={styles.quickBookCard}
            onPress={() =>
              router.push(
                `/booking/new?type=SCHEDULED&capacity=${tankerSize}${activeCity?.id ? `&cityId=${activeCity.id}` : ''}`
              )
            }
          >
            <View style={[styles.quickBookIcon, { backgroundColor: '#D8F5F0' }]}>
              <Ionicons name="calendar-outline" size={20} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.quickBookTitle}>Schedule Booking</Text>
              <Text style={styles.quickBookSub}>Book for later slot</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
          </Pressable>
        </View>

        {/* Website Benefits Single-Line Auto-Scrolling Loop */}
        <ScrollView
          ref={benefitsScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            isUserDraggingRef.current = true;
          }}
          onScrollEndDrag={(e) => {
            scrollOffsetRef.current = e.nativeEvent.contentOffset.x;
            isUserDraggingRef.current = false;
          }}
          contentContainerStyle={styles.benefitsLoopRow}
        >
          {[...dynamicHighlights, ...dynamicHighlights].map((item, idx) => (
            <View key={`${item.title}-${idx}`} style={styles.benefitItem}>
              <View style={styles.benefitIconBox}>
                <Ionicons
                  name={ICON_BY_KEY[item.icon] || 'shield-checkmark-outline'}
                  size={16}
                  color={COLORS.primary}
                />
              </View>
              <Text style={styles.benefitTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.benefitDesc} numberOfLines={2}>
                {item.desc}
              </Text>
            </View>
          ))}
        </ScrollView>

        {/* Admin-Configured Society Bulk Packages */}
        {(program?.packages?.length ?? 0) > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {program!.packages.map((pkg) => (
              <Pressable
                key={pkg.id}
                onPress={() => {
                  setTankerSize(pkg.capacityLiters);
                  setDeliveriesPerWeek(pkg.deliveriesPerWeek);
                  setTankersPerDelivery(pkg.tankersPerDelivery);
                }}
                style={{
                  width: 225,
                  backgroundColor: '#FFFFFF',
                  borderRadius: 16,
                  padding: 13,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: COLORS.primary }}>
                    {pkg.badge || pkg.code}
                  </Text>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#009F9A' }}>
                    {pkg.discountPercent}% OFF
                  </Text>
                </View>
                <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.text, marginTop: 4 }} numberOfLines={1}>
                  {pkg.name}
                </Text>
                <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }} numberOfLines={2}>
                  {pkg.capacityLiters.toLocaleString('en-IN')} L · {pkg.deliveriesPerWeek}x/wk · {pkg.tankersPerDelivery} tanker(s)
                </Text>
                <Text style={{ fontSize: 14, fontWeight: '900', color: COLORS.primary, marginTop: 6 }}>
                  {pkg.estimatedMonthlyMinor ? `${formatCurrencyMinor(pkg.estimatedMonthlyMinor)}/mo` : 'Tap to apply'}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {/* 1. Monthly Supply Estimator (Hidden per user request) */}
        {false && (
        <View style={styles.card}>
          <View style={styles.cardHeadRow}>
            <MaterialCommunityIcons name="calculator-variant" size={20} color={COLORS.primary} />
            <Text style={styles.cardTitle}>Estimate Monthly Society Supply</Text>
          </View>

          <Text style={styles.label}>Service City</Text>
          <Pressable style={styles.dropdownBox} onPress={() => setActiveDropdown('CITY')}>
            <View style={styles.dropdownLeft}>
              <Ionicons name="location-outline" size={17} color={COLORS.primary} />
              <Text style={styles.dropdownText}>
                {activeCity ? `${activeCity.name}, ${activeCity.state}` : 'Select City'}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={COLORS.muted} />
          </Pressable>

          <View style={styles.twoColRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Deliveries / Week</Text>
              <Pressable style={styles.dropdownBox} onPress={() => setActiveDropdown('FREQ')}>
                <Text style={styles.dropdownText}>{deliveriesPerWeek}x / week</Text>
                <Ionicons name="chevron-down" size={16} color={COLORS.muted} />
              </Pressable>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Tanker Size</Text>
              <Pressable style={styles.dropdownBox} onPress={() => setActiveDropdown('SIZE')}>
                <Text style={styles.dropdownText}>
                  {tankerSize >= 1000 ? `${tankerSize / 1000} KL (${tankerSize.toLocaleString('en-IN')} L)` : `${tankerSize} L`}
                </Text>
                <Ionicons name="chevron-down" size={16} color={COLORS.muted} />
              </Pressable>
            </View>
          </View>

          <View style={styles.twoColRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Tankers per Slot</Text>
              <Pressable style={styles.dropdownBox} onPress={() => setActiveDropdown('QTY')}>
                <Text style={styles.dropdownText}>
                  {tankersPerDelivery} Tanker{tankersPerDelivery > 1 ? 's' : ''}
                </Text>
                <Ionicons name="chevron-down" size={16} color={COLORS.muted} />
              </Pressable>
            </View>

            <View style={{ flex: 1.3 }}>
              <Text style={styles.label}>Preferred Time Slot</Text>
              <Pressable style={styles.dropdownBox} onPress={() => setActiveDropdown('TIME')}>
                <Text style={styles.dropdownText} numberOfLines={1}>
                  {preferredTimeWindow}
                </Text>
                <Ionicons name="chevron-down" size={16} color={COLORS.muted} />
              </Pressable>
            </View>
          </View>

          {/* Estimate Display Box */}
          <View style={styles.totalBox}>
            <View style={styles.totalTopRow}>
              <Text style={styles.totalSub}>
                Estimated Monthly ({monthlyTrips} tankers / month)
              </Text>
              {quoting && <ActivityIndicator size="small" color={COLORS.primary} />}
            </View>
            <Text style={styles.totalVal}>
              {formatCurrencyMinor(estimatedMonthlyMinor).replace(/\.00$/, '')}
            </Text>
            <Text style={styles.totalNote}>
              Approx. {formatCurrencyMinor(unitPriceMinor).replace(/\.00$/, '')}/tanker · Consolidated Monthly GST Invoice
            </Text>
          </View>
        </View>
        )}

        {/* 2. Priority Society Approval Request Form */}
        <View style={styles.card}>
          <View style={styles.priorityNotice}>
            <Ionicons name="shield-checkmark" size={18} color="#92400E" />
            <View style={{ flex: 1 }}>
              <Text style={styles.priorityNoticeTitle}>
                Priority Booking &amp; Admin Approval Flow
              </Text>
              <Text style={styles.priorityNoticeSub}>
                Society plans are reviewed and approved by TankerSeva Admin first (never broadcasted
                directly to random suppliers).
              </Text>
            </View>
          </View>

          <Text style={styles.sectionBlockTitle}>Supply Requirement</Text>

          <View style={styles.twoColRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Frequency</Text>
              <Pressable style={styles.dropdownBox} onPress={() => setActiveDropdown('FREQ')}>
                <Text style={styles.dropdownText}>{deliveriesPerWeek}x / week</Text>
                <Ionicons name="chevron-down" size={16} color={COLORS.muted} />
              </Pressable>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Tanker Size</Text>
              <Pressable style={styles.dropdownBox} onPress={() => setActiveDropdown('SIZE')}>
                <Text style={styles.dropdownText}>{tankerSize / 1000} KL</Text>
                <Ionicons name="chevron-down" size={16} color={COLORS.muted} />
              </Pressable>
            </View>
          </View>

          <View style={styles.twoColRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Tankers Required</Text>
              <Pressable style={styles.dropdownBox} onPress={() => setActiveDropdown('QTY')}>
                <Text style={styles.dropdownText}>{tankersPerDelivery} {tankersPerDelivery === 1 ? 'Tanker' : 'Tankers'}</Text>
                <Ionicons name="chevron-down" size={16} color={COLORS.muted} />
              </Pressable>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Available Time</Text>
              <Pressable style={styles.dropdownBox} onPress={() => setActiveDropdown('TIME')}>
                <Text style={styles.dropdownText} numberOfLines={1}>{preferredTimeWindow}</Text>
                <Ionicons name="chevron-down" size={16} color={COLORS.muted} />
              </Pressable>
            </View>
          </View>

          <Text style={styles.sectionBlockTitle}>Society / Association Details</Text>
          <Text style={styles.fieldLbl}>
            Society / Association Name <Text style={styles.reqStar}>*</Text>
          </Text>
          <TextInput
            value={societyName}
            onChangeText={setSocietyName}
            placeholder="Society / Apartment / Association Name"
            placeholderTextColor="#94A3B8"
            style={[
              styles.input,
              attemptedSubmit && societyName.trim().length < 2 && styles.inputErr,
            ]}
          />

          <View style={styles.twoColRow}>
            <TextInput
              value={registrationOrGstin}
              onChangeText={setRegistrationOrGstin}
              autoCapitalize="characters"
              placeholder="GSTIN / Reg. No (Optional)"
              placeholderTextColor="#94A3B8"
              style={[styles.input, { flex: 1.3 }]}
            />
            <TextInput
              value={totalFlatsOrUnits}
              onChangeText={(t) => setTotalFlatsOrUnits(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              placeholder="Flats/Units"
              placeholderTextColor="#94A3B8"
              style={[styles.input, { flex: 0.7 }]}
            />
          </View>

          <Text style={styles.fieldLbl}>
            Complete Society Address <Text style={styles.reqStar}>*</Text>
          </Text>
          <TextInput
            value={fullAddress}
            onChangeText={setFullAddress}
            multiline
            placeholder="Complete Society Address (Block, Street, Main Road, City)"
            placeholderTextColor="#94A3B8"
            style={[
              styles.input,
              { minHeight: 68, textAlignVertical: 'top' },
              attemptedSubmit && fullAddress.trim().length < 5 && styles.inputErr,
            ]}
          />

          <View style={styles.twoColRow}>
            <TextInput
              value={localityName}
              onChangeText={setLocalityName}
              placeholder="Locality / Sector"
              placeholderTextColor="#94A3B8"
              style={[styles.input, { flex: 1.2 }]}
            />
            <TextInput
              value={pincode}
              onChangeText={(t) => setPincode(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="Pincode"
              placeholderTextColor="#94A3B8"
              style={[styles.input, { flex: 0.8 }]}
            />
          </View>

          <TextInput
            value={gateInstructions}
            onChangeText={setGateInstructions}
            placeholder="Gate entry, overhead tank / sump instructions (Optional)"
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />

          <Text style={[styles.sectionBlockTitle, { marginTop: 8 }]}>
            Authorised Person &amp; Site Contact Details
          </Text>
          <Text style={styles.fieldLbl}>
            Authorised Person Name <Text style={styles.reqStar}>*</Text>
          </Text>
          <TextInput
            value={authorisedPersonName}
            onChangeText={setAuthorisedPersonName}
            placeholder="Authorised Person Name (Secretary / Manager)"
            placeholderTextColor="#94A3B8"
            style={[
              styles.input,
              attemptedSubmit && authorisedPersonName.trim().length < 2 && styles.inputErr,
            ]}
          />
          <View style={styles.twoColRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLbl}>Designation</Text>
              <TextInput
                value={authorisedDesignation}
                onChangeText={setAuthorisedDesignation}
                placeholder="e.g. Secretary"
                placeholderTextColor="#94A3B8"
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLbl}>
                Authorised Mobile <Text style={styles.reqStar}>*</Text>
              </Text>
              <TextInput
                value={authorisedPersonMobile}
                onChangeText={setAuthorisedPersonMobile}
                keyboardType="phone-pad"
                maxLength={13}
                placeholder="10-digit mobile"
                placeholderTextColor="#94A3B8"
                style={[
                  styles.input,
                  attemptedSubmit &&
                    !/^[6-9]\d{9}$/.test(authorisedPersonMobile.replace(/\D/g, '').slice(-10)) &&
                    styles.inputErr,
                ]}
              />
            </View>
          </View>

          <View style={styles.twoColRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLbl}>
                Site Contact Name <Text style={styles.reqStar}>*</Text>
              </Text>
              <TextInput
                value={contactPersonName}
                onChangeText={setContactPersonName}
                placeholder="Supervisor / Gate"
                placeholderTextColor="#94A3B8"
                style={[
                  styles.input,
                  attemptedSubmit && contactPersonName.trim().length < 2 && styles.inputErr,
                ]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLbl}>
                Contact Mobile <Text style={styles.reqStar}>*</Text>
              </Text>
              <TextInput
                value={contactPersonMobile}
                onChangeText={setContactPersonMobile}
                keyboardType="phone-pad"
                maxLength={13}
                placeholder="10-digit mobile"
                placeholderTextColor="#94A3B8"
                style={[
                  styles.input,
                  attemptedSubmit &&
                    !/^[6-9]\d{9}$/.test(contactPersonMobile.replace(/\D/g, '').slice(-10)) &&
                    styles.inputErr,
                ]}
              />
            </View>
          </View>

          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Preferred start date or special requirements (Optional)"
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />

          {formError ? (
            <View style={styles.errBanner}>
              <Text style={styles.errBannerTxt}>{formError}</Text>
            </View>
          ) : null}

          <Pressable
            style={[styles.ctaBtn, submitMutation.isPending && { opacity: 0.65 }]}
            disabled={submitMutation.isPending}
            onPress={() => {
              setFormError(null);
              setAttemptedSubmit(true);
              const authLast10 = authorisedPersonMobile.replace(/\D/g, '').slice(-10);
              const siteLast10 = contactPersonMobile.replace(/\D/g, '').slice(-10);
              if (
                societyName.trim().length < 2 ||
                fullAddress.trim().length < 5 ||
                authorisedPersonName.trim().length < 2 ||
                !/^[6-9]\d{9}$/.test(authLast10) ||
                contactPersonName.trim().length < 2 ||
                !/^[6-9]\d{9}$/.test(siteLast10)
              ) {
                setFormError(
                  'Please fill all mandatory (*) fields with valid 10-digit Indian mobile numbers.'
                );
                return;
              }
              if (!user && !useCustomerAuthStore.getState().user) {
                setLoginOpen(true);
                return;
              }
              submitMutation.mutate();
            }}
          >
            <Ionicons name="shield-checkmark-outline" size={18} color="#FFFFFF" />
            <Text style={styles.ctaText}>
              {submitMutation.isPending
                ? 'Submitting for Admin Approval...'
                : 'Request Priority Society Plan Approval →'}
            </Text>
          </Pressable>
        </View>

        {/* 3. Customer's Submitted Society Plans & Approval Status */}
        {myPlans.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>My Society Plan Requests</Text>
            <View style={{ gap: 10, marginTop: 6 }}>
              {myPlans.map((p) => (
                <View key={p.id} style={styles.planStatusCard}>
                  <View style={styles.planStatusTop}>
                    <Text style={styles.planCode}>#{p.requestCode}</Text>
                    <View
                      style={[
                        styles.planBadge,
                        p.status === 'APPROVED'
                          ? { backgroundColor: '#D8F5F0' }
                          : p.status === 'REJECTED'
                            ? { backgroundColor: '#FEE2E2' }
                            : { backgroundColor: '#FEF3C7' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.planBadgeText,
                          p.status === 'APPROVED'
                            ? { color: '#123456' }
                            : p.status === 'REJECTED'
                              ? { color: '#B91C1C' }
                              : { color: '#92400E' },
                        ]}
                      >
                        {p.status.replace(/_/g, ' ')}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.planSocietyName}>{p.societyName}</Text>
                  <Text style={styles.planMeta}>
                    {p.cityName} · {p.deliveriesPerWeek}x/wk ·{' '}
                    {p.capacityLiters.toLocaleString('en-IN')} L ({p.tankersPerDelivery} tanker/slot)
                  </Text>
                  <Text style={styles.planMeta}>
                    Est. {formatCurrencyMinor(p.estimatedMonthlyMinor).replace(/\.00$/, '')}/mo ·{' '}
                    {p.preferredTimeWindow}
                  </Text>
                  {p.adminReviewNotes && (
                    <Text style={styles.planAdminNote}>Admin Note: {p.adminReviewNotes}</Text>
                  )}
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Dropdown Picker Modal */}
      <Modal
        visible={activeDropdown !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setActiveDropdown(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setActiveDropdown(null)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {activeDropdown === 'CITY'
                ? 'Select Service City'
                : activeDropdown === 'FREQ'
                  ? 'Deliveries per Week'
                  : activeDropdown === 'SIZE'
                    ? 'Select Tanker Size'
                    : activeDropdown === 'QTY'
                      ? 'Tankers per Slot'
                      : 'Preferred Time Slot'}
            </Text>

            <ScrollView style={{ maxHeight: 320 }}>
              {activeDropdown === 'CITY' &&
                cities.map((c) => (
                  <Pressable
                    key={c.id}
                    style={[styles.modalOpt, cityId === c.id && styles.modalOptActive]}
                    onPress={() => {
                      setCityId(c.id);
                      setActiveDropdown(null);
                    }}
                  >
                    <Text style={styles.modalOptTxt}>
                      {c.name}, {c.state}
                    </Text>
                    {cityId === c.id && (
                      <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                    )}
                  </Pressable>
                ))}

              {activeDropdown === 'FREQ' &&
                FREQUENCY_OPTIONS.map((f) => (
                  <Pressable
                    key={f}
                    style={[styles.modalOpt, deliveriesPerWeek === f && styles.modalOptActive]}
                    onPress={() => {
                      setDeliveriesPerWeek(f);
                      setActiveDropdown(null);
                    }}
                  >
                    <Text style={styles.modalOptTxt}>
                      {f} {f === 1 ? 'Delivery' : 'Deliveries'} / Week ({f * 4 * tankersPerDelivery}{' '}
                      tankers/month)
                    </Text>
                    {deliveriesPerWeek === f && (
                      <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                    )}
                  </Pressable>
                ))}

              {activeDropdown === 'SIZE' &&
                cityCapacities.map((cap) => (
                  <Pressable
                    key={cap}
                    style={[styles.modalOpt, tankerSize === cap && styles.modalOptActive]}
                    onPress={() => {
                      setTankerSize(cap);
                      setActiveDropdown(null);
                    }}
                  >
                    <Text style={styles.modalOptTxt}>
                      {cap >= 1000 ? `${cap / 1000} KL` : `${cap} L`} ({cap.toLocaleString('en-IN')}{' '}
                      Liters)
                    </Text>
                    {tankerSize === cap && (
                      <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                    )}
                  </Pressable>
                ))}

              {activeDropdown === 'QTY' &&
                TANKERS_PER_SLOT_OPTIONS.map((q) => (
                  <Pressable
                    key={q}
                    style={[styles.modalOpt, tankersPerDelivery === q && styles.modalOptActive]}
                    onPress={() => {
                      setTankersPerDelivery(q);
                      setActiveDropdown(null);
                    }}
                  >
                    <Text style={styles.modalOptTxt}>
                      {q} Tanker{q > 1 ? 's' : ''} per delivery slot
                    </Text>
                    {tankersPerDelivery === q && (
                      <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                    )}
                  </Pressable>
                ))}

              {activeDropdown === 'TIME' &&
                TIME_WINDOWS.map((tw) => (
                  <Pressable
                    key={tw}
                    style={[styles.modalOpt, preferredTimeWindow === tw && styles.modalOptActive]}
                    onPress={() => {
                      setPreferredTimeWindow(tw);
                      setActiveDropdown(null);
                    }}
                  >
                    <Text style={styles.modalOptTxt}>{tw}</Text>
                    {preferredTimeWindow === tw && (
                      <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                    )}
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
      <CustomerLoginSheet
        visible={loginOpen}
        onClose={() => setLoginOpen(false)}
        onAuthenticated={() => submitMutation.mutate()}
        title="Login to Submit Society Plan"
        subtitle="Verify your mobile number with OTP to send your request to TankerSeva Admin."
      />

      {/* Centered Thank You & Waiting for Admin Approval Popup */}
      <Modal
        visible={Boolean(thankYouModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setThankYouModal(null)}
      >
        <View style={styles.centerModalOverlay}>
          <View style={styles.centerModalCard}>
            <View style={styles.thankYouIconWrap}>
              <Ionicons name="checkmark-circle" size={44} color="#009F9A" />
            </View>
            <Text style={styles.thankYouTitle}>Thank You!</Text>
            <Text style={styles.thankYouSub}>
              Request #{thankYouModal?.requestCode} for{' '}
              <Text style={{ fontWeight: '800', color: COLORS.text }}>
                {thankYouModal?.societyName}
              </Text>{' '}
              has been submitted successfully.
            </Text>
            <View style={styles.thankYouWaitBox}>
              <Ionicons name="time-outline" size={18} color="#B45309" />
              <Text style={styles.thankYouWaitText}>
                Waiting for TankerSeva Admin approval &amp; agreement. Once Admin sends the agreement, you can sign it from My Dashboard to start service.
              </Text>
            </View>
            <Pressable
              style={styles.thankYouPrimaryBtn}
              onPress={() => {
                setThankYouModal(null);
                router.replace('/dashboard');
              }}
            >
              <Text style={styles.thankYouPrimaryText}>View Status in My Dashboard →</Text>
            </Pressable>
            <Pressable
              style={styles.thankYouCloseBtn}
              onPress={() => setThankYouModal(null)}
            >
              <Text style={styles.thankYouCloseText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </BottomSheetScreen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  page: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 14, paddingBottom: 36, gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { fontSize: 19, fontWeight: '900', color: COLORS.text },
  headerSub: { fontSize: 11, color: COLORS.muted, fontWeight: '600' },

  heroCard: { backgroundColor: COLORS.primary, borderRadius: 20, padding: 16 },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.sand,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  heroPillText: { fontSize: 10, fontWeight: '800', color: COLORS.primary },
  heroTitle: { fontSize: 19, fontWeight: '900', color: '#FFFFFF' },
  heroSub: { fontSize: 12, color: COLORS.sand, marginTop: 6, lineHeight: 17 },

  quickBookRow: { flexDirection: 'row', gap: 10 },
  quickBookCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickBookIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickBookTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  quickBookSub: { fontSize: 10, color: COLORS.muted, marginTop: 1 },

  benefitsLoopRow: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  benefitItem: {
    width: 170,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  benefitIconBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#D8F5F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  benefitTitle: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  benefitDesc: { fontSize: 10, color: COLORS.muted, marginTop: 2, lineHeight: 14 },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  label: { fontSize: 11, fontWeight: '700', color: COLORS.muted, marginTop: 10, marginBottom: 5 },
  twoColRow: { flexDirection: 'row', gap: 8 },
  dropdownBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
  },
  dropdownLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  dropdownText: { fontSize: 13, fontWeight: '700', color: COLORS.text, flex: 1 },

  totalBox: {
    marginTop: 14,
    backgroundColor: COLORS.sand,
    borderRadius: 14,
    padding: 13,
    alignItems: 'center',
  },
  totalTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  totalSub: { fontSize: 11, color: COLORS.primary, fontWeight: '700' },
  totalVal: { fontSize: 25, fontWeight: '900', color: COLORS.primary, marginTop: 2 },
  totalNote: { fontSize: 10, color: '#475569', marginTop: 3, textAlign: 'center' },

  priorityNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 12,
  },
  priorityNoticeTitle: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  priorityNoticeSub: { fontSize: 11, color: '#78350F', marginTop: 2, lineHeight: 15 },
  sectionBlockTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.text,
    backgroundColor: '#FFFFFF',
    marginBottom: 9,
  },
  ctaBtn: {
    marginTop: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },

  planStatusCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#F8FAFC',
  },
  planStatusTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planCode: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  planBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  planBadgeText: { fontSize: 10, fontWeight: '800' },
  planSocietyName: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  planMeta: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  planAdminNote: { fontSize: 11, color: COLORS.primary, fontWeight: '700', marginTop: 4 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#123456',
  },
  errBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#DC2626',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  errBannerTxt: { color: '#DC2626', fontSize: 12, fontWeight: '700' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  modalOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    borderRadius: 8,
  },
  modalOptActive: { backgroundColor: '#D8F5F0' },
  modalOptTxt: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  fieldLbl: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
    marginTop: 4,
  },
  reqStar: { color: '#DC2626', fontWeight: '900' },
  inputErr: { borderColor: '#DC2626', borderWidth: 1.5, backgroundColor: '#FEF2F2' },
  centerModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 38, 28, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  centerModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    gap: 10,
  },
  thankYouIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#D8F5F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thankYouTitle: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  thankYouSub: { fontSize: 13, color: COLORS.muted, textAlign: 'center', lineHeight: 19 },
  thankYouWaitBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 12,
    width: '100%',
  },
  thankYouWaitText: { flex: 1, fontSize: 12, color: '#92400E', fontWeight: '600', lineHeight: 17 },
  thankYouPrimaryBtn: {
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  thankYouPrimaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  thankYouCloseBtn: { paddingVertical: 8, paddingHorizontal: 16 },
  thankYouCloseText: { color: COLORS.muted, fontSize: 13, fontWeight: '700' },
});
