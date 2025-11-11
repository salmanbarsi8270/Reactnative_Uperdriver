// RideAcceptScreen.tsx - OPTIMIZED VERSION WITH MAP ROUTES
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, Alert, TextInput, ScrollView, KeyboardAvoidingView, Platform, Animated, Dimensions, Modal, PanResponder, Linking } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { useDriverEmail } from '../hooks/useDriverEmail';
import { db } from '../../firebase_confing/firebase';
import { collection, deleteField, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where } from '@react-native-firebase/firestore';
import Payment from '../components/Payment';
import { Entypo, FontAwesome5, Foundation, Ionicons, MaterialIcons } from '@expo/vector-icons';
import messaging from "@react-native-firebase/messaging";
import axios from "axios"; 
import Constants from "expo-constants";
const SERVER_URL = "https://notification-backend-dgmj.onrender.com/send-notification"; 
import * as LinkingExpo from "expo-linking";
const { height } = Dimensions.get('window');

type RideStatus = 'pending' | 'accepted' | 'arrived' | 'picked' | 'started' | 'completed' | 'cancelled' | 'rejected';

const PANEL_MIN_HEIGHT = 140;
const PANEL_MAX_HEIGHT = height * 0.7;
const PANEL_DEFAULT_HEIGHT = height * 0.55;

// Add your Google Maps API Key here
const GOOGLE_MAPS_API_KEY = Constants?.expoConfig?.extra?.GOOGLE_MAPS_API_KEY || "";

const RideAcceptScreen = () => {
  const [driverLocation, setDriverLocation] = useState<any>(null);
  const [pickupLocation, setPickupLocation] = useState<any>(null);
  const [dropoffLocation, setDropoffLocation] = useState<any>(null);
  const [rideData, setRideData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [rideStatus, setRideStatus] = useState<RideStatus | null>(null);
  const [distanceToPickup, setDistanceToPickup] = useState<number>(0);
  const [distanceToDropoff, setDistanceToDropoff] = useState<number>(0);
  const [showOtpCard, setShowOtpCard] = useState<boolean>(false);
  const [showPaymentModal, setShowPaymentModal] = useState<boolean>(false);
  const [paymentCompleted, setPaymentCompleted] = useState<boolean>(false);
  const [loadingError, setLoadingError] = useState<string>('');
  const [routeCoordinates, setRouteCoordinates] = useState<any[]>([]);
  const [routeLoading, setRouteLoading] = useState<boolean>(false);
  const [sharedLocation, setSharedLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [otploading, setotploading] = useState(false)


  const mapRef = useRef<any>(null);
  const drivermail = useDriverEmail();
  const locationSubscription = useRef<any>(null);
  const unsubscribeRide = useRef<any>(null);

  const panelHeight = useRef(new Animated.Value(PANEL_DEFAULT_HEIGHT)).current;
  const [isPanelExpanded, setIsPanelExpanded] = useState(true);

  // Initialize panel height without causing re-render warnings
  useEffect(() => {panelHeight.setValue(PANEL_DEFAULT_HEIGHT);}, []);

  // Deep link location show
 useEffect(() => {
  let isMounted = true;

  const handleDeepLink = (event: { url: string }) => {
    const { url } = event;
    console.log("🔗 Deep link received in RideAcceptScreen:", url);

    try {
      let lat: number | null = null;
      let lng: number | null = null;

      if (url.startsWith("geo:")) {
        // geo:lat,lng
        const geoMatch = url.match(/geo:([-\d.]+),([-\d.]+)/);
        if (geoMatch) {
          lat = parseFloat(geoMatch[1]);
          lng = parseFloat(geoMatch[2]);
        }
      } else {
        // taxigo://rideaccept?ll=lat,lng or taxigo://rideaccept?q=lat,lng
        const parsed = LinkingExpo.parse(url);
        const latLng = parsed.queryParams?.q || parsed.queryParams?.ll || "";
        if (latLng) {
          const coords = (latLng as string).split(",").map(Number);
          if (coords.length >= 2) {
            lat = coords[0];
            lng = coords[1];
          }
        }
      }

      if (lat !== null && lng !== null && isMounted) {
        console.log("✅ Parsed coordinates:", { lat, lng });
        setPickupLocation({ latitude: lat, longitude: lng });
        setSharedLocation({ lat, lng });
        mapRef.current?.animateToRegion({
          latitude: lat,
          longitude: lng,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        });
      }
    } catch (error) {
      console.error("❌ Deep link parsing error:", error);
    }
  };

  const subscription = LinkingExpo.addEventListener("url", handleDeepLink);

  LinkingExpo.getInitialURL()
    .then((url) => {
      if (url) handleDeepLink({ url });
    })
    .catch((err) => console.error("Error getting initial URL:", err));

  return () => {
    isMounted = false;
    subscription.remove();
  };
}, []);




  const [otp, setOtp] = useState<string>('');
  const [enteredOtp, setEnteredOtp] = useState<string>('');
  const [otperror, setotperror] = useState('');

  const lastProcessedRideId = useRef<string | null>(null);
  const lastProcessedStatus = useRef<RideStatus | null>(null);
  const isUpdatingStatus = useRef<boolean>(false);
  const alertsShown = useRef<Set<string>>(new Set());

  const loadingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    loadingTimeoutRef.current = setTimeout(() => {
      if (loading) {
        console.log('⏱️ Loading timeout - forcing stop');
        setLoading(false);
        setLoadingError('Loading took too long. Please check your connection.');
      }
    }, 15000);

    return () => {
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
      }
    };
  }, [loading]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 10,
      onPanResponderMove: (_, gestureState) => {
        const newHeight = isPanelExpanded ? PANEL_DEFAULT_HEIGHT - gestureState.dy : PANEL_MIN_HEIGHT - gestureState.dy;
        
        // Use direct setValue to avoid reading during render
        if (newHeight >= PANEL_MIN_HEIGHT && newHeight <= PANEL_MAX_HEIGHT) {
          panelHeight.setValue(newHeight);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        const velocity = gestureState.vy;
        const dy = gestureState.dy;
        
        if (velocity < -0.5 || dy < -50) {
          expandPanel();
        } else if (velocity > 0.5 || dy > 50) {
          collapsePanel();
        } else {
          // Use a condition based on dy instead of reading value
          const estimatedHeight = isPanelExpanded  ? PANEL_DEFAULT_HEIGHT - dy  : PANEL_MIN_HEIGHT - dy;
          
          if (estimatedHeight > (PANEL_MIN_HEIGHT + PANEL_DEFAULT_HEIGHT) / 2) {
            expandPanel();
          } else {
            collapsePanel();
          }
        }
      },
    })
  ).current;

  const expandPanel = useCallback(() => {
    setIsPanelExpanded(true);
    Animated.spring(panelHeight, { toValue: PANEL_DEFAULT_HEIGHT, useNativeDriver: false, tension: 50, friction: 10,}).start();}, [panelHeight]);

  const collapsePanel = useCallback(() => {
    setIsPanelExpanded(false);
    Animated.spring(panelHeight, { toValue: PANEL_MIN_HEIGHT, useNativeDriver: false, tension: 50, friction: 10,}).start();}, [panelHeight]);

  const togglePanel = useCallback(() => {
    if (isPanelExpanded) {
      collapsePanel();
    } else {
      expandPanel();
    }
  }, [isPanelExpanded, collapsePanel, expandPanel]);

  // Fetch route from Google Directions API
  const fetchRoute = useCallback(async (origin: any, destination: any) => {
    if (!origin || !destination) return;
    
    try {
      setRouteLoading(true);
      const originStr = `${origin.latitude},${origin.longitude}`;
      const destinationStr = `${destination.latitude},${destination.longitude}`;
      
      const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${originStr}&destination=${destinationStr}&key=${GOOGLE_MAPS_API_KEY}&mode=driving`;
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.status === 'OK' && data.routes.length > 0) {
        const points = data.routes[0].overview_polyline.points;
        const coordinates = decodePolyline(points);
        setRouteCoordinates(coordinates);
        
        // Fit map to show the entire route
        if (mapRef.current && coordinates.length > 0) {
          try {
            (mapRef.current as any).fitToCoordinates(coordinates, {
              edgePadding: { top: 100, bottom: 450, left: 80, right: 80 },
              animated: true,
            });
          } catch (e) {
            console.warn('fitToCoordinates error', e);
          }
        }
      } else {
        console.warn('Route not found:', data.status);
        setRouteCoordinates([]);
      }
    } catch (error) {
      console.error('Error fetching route:', error);
      setRouteCoordinates([]);
    } finally {
      setRouteLoading(false);
    }
  }, []);

  // Decode polyline points from Google Directions API
  const decodePolyline = (encoded: string) => {
    const points = [];
    let index = 0, len = encoded.length;
    let lat = 0, lng = 0;
    
    while (index < len) {
      let b, shift = 0, result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const dlat = ((result & 1) ? ~(result >> 1) : (result >> 1));
      lat += dlat;
      
      shift = 0;
      result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const dlng = ((result & 1) ? ~(result >> 1) : (result >> 1));
      lng += dlng;
      
      points.push({
        latitude: lat * 1e-5,
        longitude: lng * 1e-5,
      });
    }
    
    return points;
  };

  // Fetch route when locations change
  useEffect(() => {
    if (driverLocation && pickupLocation && rideStatus !== 'picked' && rideStatus !== 'started') {
      fetchRoute(driverLocation, pickupLocation);
    } else if (driverLocation && dropoffLocation && (rideStatus === 'picked' || rideStatus === 'started')) {
      fetchRoute(driverLocation, dropoffLocation);
    } else {
      setRouteCoordinates([]);
    }
  }, [driverLocation, pickupLocation, dropoffLocation, rideStatus, fetchRoute]);

  useEffect(() => {
    getCurrentLocation();
    return () => {
      if (locationSubscription.current?.remove) {
        locationSubscription.current.remove();
      }
      if (unsubscribeRide.current) {
        unsubscribeRide.current();
      }
    };
  }, []);

  useEffect(() => {
    if (drivermail) {
      listenToPendingRides();
    }
    return () => {
      if (unsubscribeRide.current) {
        unsubscribeRide.current();
      }
    };
  }, [drivermail]);

  useEffect(() => {
    if (driverLocation && pickupLocation && rideStatus !== 'picked' && rideStatus !== 'started' && rideStatus !== 'completed') {
      const dist = calculateDistance(
        driverLocation.latitude,
        driverLocation.longitude,
        pickupLocation.latitude,
        pickupLocation.longitude
      );
      setDistanceToPickup(dist);
    }

    if (driverLocation && dropoffLocation && (rideStatus === 'picked' || rideStatus === 'started')) {
      const dist = calculateDistance(
        driverLocation.latitude,
        driverLocation.longitude,
        dropoffLocation.latitude,
        dropoffLocation.longitude
      );
      setDistanceToDropoff(dist);
    }
  }, [driverLocation, pickupLocation, dropoffLocation, rideStatus]);

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const toRad = (value: number): number => (value * Math.PI) / 180;

  const getCurrentLocation = async () => {
    try {
      console.log('📍 Requesting location...');
      let { status } = await Location.requestForegroundPermissionsAsync();
      
      if (status !== 'granted') {
        console.log('❌ Location permission denied');
        setDriverLocation(defaultRegion);
        setLoading(false);
        setLoadingError('Location permission denied. Using default location.');
        return;
      }

      console.log('📍 Getting location...');
      let location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      
      const { latitude, longitude } = location.coords;
      console.log('✅ Location obtained:', latitude, longitude);
      
      setDriverLocation({ 
        latitude, 
        longitude, 
        latitudeDelta: 0.01, 
        longitudeDelta: 0.01 
      });
      
      setLoading(false);
      startLocationTracking();
    } catch (error) {
      console.error('❌ Location error:', error);
      setDriverLocation(defaultRegion);
      setLoading(false);
      setLoadingError('Using default location. Please enable location services.');
    }
  };

  const startLocationTracking = async () => {
    try {
      locationSubscription.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 },
        (location) => {
          const { latitude, longitude } = location.coords;
          setDriverLocation({ latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 });
        }
      );
    } catch (error) {
      console.log('Location tracking error:', error);
    }
  };

  const listenToPendingRides = useCallback(() => {
    try {
      const ridesRef = collection(db, 'rides');
      const q = query(
        ridesRef,
        where('driverEmail', '==', drivermail),
        where('status', 'in', ['pending', 'accepted', 'arrived', 'picked', 'started'])
      );

      if (unsubscribeRide.current) {
        unsubscribeRide.current();
      }

      unsubscribeRide.current = onSnapshot(
        q,
        (snapshot) => {
          setLoading(false);
          if (loadingTimeoutRef.current) {
            clearTimeout(loadingTimeoutRef.current);
          }

          if (isUpdatingStatus.current) {
            console.log('Skipping snapshot - status update in progress');
            return;
          }

          if (snapshot.empty) {
            if (lastProcessedRideId.current !== null) {
              lastProcessedRideId.current = null;
              lastProcessedStatus.current = null;
              alertsShown.current.clear();
              
              setRideData(null);
              setPickupLocation(null);
              setDropoffLocation(null);
              setRideStatus(null);
              setOtp('');
              setShowOtpCard(false);
              setPaymentCompleted(false);
              setShowPaymentModal(false);
              setRouteCoordinates([]);
            }
            return;
          }

          const docSnap = snapshot.docs[0];
          const data: any = { id: docSnap.id, ...docSnap.data() };

          const isSameRide = lastProcessedRideId.current === data.id;
          const isSameStatus = lastProcessedStatus.current === data.status;

          if (isSameRide && isSameStatus) {
            return;
          }

          lastProcessedRideId.current = data.id;
          lastProcessedStatus.current = data.status;

          setRideData(data);
          setRideStatus(data.status);

          if (data.otp) setOtp(data.otp);

          if (data.pickup?.latitude && data.pickup?.longitude) {
            setPickupLocation({ latitude: data.pickup.latitude, longitude: data.pickup.longitude });
          }

          if (data.dropoff?.latitude && data.dropoff?.longitude) {
            setDropoffLocation({ latitude: data.dropoff.latitude, longitude: data.dropoff.longitude });
          }

          if (!isSameRide || data.status === 'pending') {
            expandPanel();
          }

          setTimeout(() => fitMapToMarkers(), 500);
        },
        (error) => {
          console.error('Error listening to rides:', error);
          setLoading(false);
          setLoadingError('Failed to load rides');
        }
      );
    } catch (error) {
      console.error('Error setting up listener:', error);
      setLoading(false);
      setLoadingError('Failed to set up ride listener');
    }
  }, [drivermail, expandPanel]);

  const generateOtp = () => Math.floor(100000 + Math.random() * 900000).toString();

  const updateRideStatus = async (rideId: string, updates: any) => {
    isUpdatingStatus.current = true;
    try {
      const rideRef = doc(db, 'rides', rideId);
      await updateDoc(rideRef, updates);
      
      if (updates.status) {
        lastProcessedStatus.current = updates.status;
        setRideStatus(updates.status);
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    } catch (error) {
      console.error('Update ride status error:', error);
      throw error;
    } finally {
      isUpdatingStatus.current = false;
    }
  };

  const acceptRide = async () => {
    if (!rideData?.id) return;
    const alertKey = `accept-${rideData.id}`;
    if (alertsShown.current.has(alertKey)) return;

    try {
      // ✅ 1. Get ride doc from Firestore
      const rideRef = doc(db, "rides", rideData.id);
      const rideSnap = await getDoc(rideRef);

      if (!rideSnap.exists()) {
        Alert.alert("Error", "Ride not found.");
        return;
      }

      const rideInfo:any = rideSnap.data();
      const customerFcmToken = rideInfo.customerFcmToken; 

      // ✅ 2. Update ride status with driver info
      const otpCode = generateOtp();
      const driverFcm = await messaging().getToken();

      await updateDoc(rideRef, {
        status: "accepted",
        driverFcmToken: driverFcm,
        otp: otpCode,
        acceptedAt: new Date(),
      });

      setOtp(otpCode);
      alertsShown.current.add(alertKey);
      Alert.alert("Success", "Ride accepted! Navigate to pickup location.");

      // ✅ 3. Notify the customer (send to server)
      if (customerFcmToken) {
        const payload = {
          token: customerFcmToken,
          title: "🚘 Your Ride Has Been Accepted!",
          body: `Driver ${rideData.driverName || "Your driver"} is on the way.`,
          data: { rideId: rideData.id, action: "ride_accepted",},
        };

        console.log("📤 Sending FCM notification to customer:", payload);

        await axios.post(SERVER_URL, payload);
      } else {
        console.warn("⚠️ No customer FCM token found in ride data");
      }
    } catch (error) {
      console.error("❌ Error accepting ride:", error);
      Alert.alert("Error", "Could not accept ride. Please try again.");
    }
  };

  const rejectRide = async () => {
    if (!rideData?.id) return;

    Alert.alert('Reject Ride', 'Are you sure you want to reject this ride?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reject',
        style: 'destructive',
        onPress: async () => {
          try {
            await updateRideStatus(rideData.id, {
              status: 'rejected',
              cancelledBy: 'driver',
              cancelledAt: new Date()
            });

            try {
              const rideRef = doc(db, "rides", rideData.id);
              const rideSnap = await getDoc(rideRef);
              const rideInfo: any = rideSnap.data();
              const customerFcmToken = rideInfo.customerFcmToken;
              const driverRef = doc(db, 'uper_drivers', rideData.driverEmail);
              const payload = {
                token: customerFcmToken,
                title: "🚘 Your Ride Has Been Rejected!",
                body: "So, You can book another ride..",
                data: { rideId: rideData.id, action: "ride_rejected",},
              };
              await axios.post(SERVER_URL, payload);
              await updateDoc(driverRef, { status: 'online' });
            } catch (e) {
              console.warn('Could not update driver status:', e);
            }

            lastProcessedRideId.current = null;
            lastProcessedStatus.current = null;
            alertsShown.current.clear();
            setRideData(null);
            setRideStatus(null);
            setRouteCoordinates([]);

            Alert.alert('Ride Rejected', 'You rejected the ride successfully.');
          } catch (error) {
            console.error('Error rejecting ride:', error);
            Alert.alert('Error', 'Could not reject ride. Please try again.');
          }
        },
      },
    ]);
  };

  const arrivedAtPickup = async () => {
    if (!rideData?.id) return;
    const alertKey = `arrived-${rideData.id}`;
    if (alertsShown.current.has(alertKey)) return;

    try {
      await updateRideStatus(rideData.id, {
        status: 'arrived',
        arrivedAt: new Date()
      });

      alertsShown.current.add(alertKey);
      Alert.alert('Arrived', 'You have arrived at pickup location.');
    } catch (error) {
      console.error('Error updating status:', error);
      Alert.alert('Error', 'Could not update status. Please try again.');
    }
  };

  const pickCustomer = async() => {
    setotploading(true)
    const rideRef = doc(db, "rides", rideData.id);
    const rideSnap = await getDoc(rideRef);
    const rideInfo: any = rideSnap.data();
    const customerFcmToken = rideInfo.customerFcmToken;
    const driverRef = doc(db, 'uper_drivers', rideData.driverEmail);
    const payload = {
      token: customerFcmToken,
      title: "🔑 Your Ride OTP",
      body: `Your driver has been arrived.\nYour OTP is ${rideInfo.otp},Share this with your driver to start the ride..`,
      data: { rideId: rideData.id, otp: rideInfo.otp, action: "ride_accepted",},
    };
    await axios.post(SERVER_URL, payload);
    setShowOtpCard(true);
    setotploading(false)
    expandPanel();
  };

  const handleOtpVerification = async () => {
    if (enteredOtp.trim() === otp.trim()) {
      const alertKey = `picked-${rideData.id}`;
      if (alertsShown.current.has(alertKey)) return;

      try {
        await updateRideStatus(rideData.id, {
          status: 'picked',
          pickedAt: new Date(),
          startedAt: new Date()
        });

        setShowOtpCard(false);
        setEnteredOtp('');
        setotperror('');
        alertsShown.current.add(alertKey);

        Alert.alert('Success', 'Customer picked up! Navigate to dropoff location.');
      } catch (error) {
        console.error('Error starting ride:', error);
        Alert.alert('Error', 'Could not start ride. Please try again.');
      }
    } else {
      setotperror('Incorrect OTP, please enter valid OTP.');
    }
  };

  const handlePaymentSuccess = () => {
    setPaymentCompleted(true);
    setShowPaymentModal(false);
    completeRideAfterPayment();
  };

  const completeRideAfterPayment = async () => {
    if (!rideData?.id) return;
    const alertKey = `completed-${rideData.id}`;
    if (alertsShown.current.has(alertKey)) return;

    try {
      await updateRideStatus(rideData.id, {
        status: 'completed',
        completedAt: new Date(),
        paymentStatus: 'completed'
      });

      try {
        const driverRef = doc(db, 'uper_drivers', rideData.driverEmail);
        await updateDoc(driverRef, { status: 'online' });
      } catch (e) {
        console.warn('Could not update driver status:', e);
      }

      alertsShown.current.add(alertKey);
      Alert.alert('Success', `Ride completed successfully!\n\nPayment Received: ₹${rideData.fare}`);

      lastProcessedRideId.current = null;
      lastProcessedStatus.current = null;
      alertsShown.current.clear();

      setRideData(null);
      setPickupLocation(null);
      setDropoffLocation(null);
      setRideStatus(null);
      setOtp('');
      setShowOtpCard(false);
      setEnteredOtp('');
      setPaymentCompleted(false);
      setRouteCoordinates([]);
    } catch (error) {
      console.error('Error completing ride:', error);
      Alert.alert('Error', 'Could not complete ride. Please try again.');
    }
  };

  const completeRide = async () => {
    if (!rideData?.id) return;

    Alert.alert('Complete Ride', 'Have you dropped off the customer at their destination?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Complete', onPress: () => setShowPaymentModal(true) },
    ]);
  };

  const fitMapToMarkers = useCallback(() => {
    if (!mapRef.current || !driverLocation) return;

    const coordinates: any[] = [{ latitude: driverLocation.latitude, longitude: driverLocation.longitude }];

    if ((rideStatus === 'picked' || rideStatus === 'started') && dropoffLocation) {
      coordinates.push({ latitude: dropoffLocation.latitude, longitude: dropoffLocation.longitude });
    } else if (pickupLocation) {
      coordinates.push({ latitude: pickupLocation.latitude, longitude: pickupLocation.longitude });
    }

    if (coordinates.length > 1 && mapRef.current && (mapRef.current as any).fitToCoordinates) {
      try {
        (mapRef.current as any).fitToCoordinates(coordinates, {
          edgePadding: { top: 100, bottom: 450, left: 80, right: 80 },
          animated: true,
        });
      } catch (e) {
        console.warn('fitToCoordinates error', e);
      }
    }
  }, [driverLocation, pickupLocation, dropoffLocation, rideStatus]);

  const defaultRegion = {
    latitude: 9.747342577580502,
    longitude: 77.32812267514066,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  };

  const getStatusConfig = () => {
    switch (rideStatus) {
      case 'pending':
        return { color: 'bg-amber-500', text: 'New Ride Request', icon: <Foundation name="burst-new" size={24} color="white" /> };
      case 'accepted':
        return { color: 'bg-blue-500', text: 'Going to Pickup', icon: <FontAwesome5 name="car-side" size={22} color="white" /> };
      case 'arrived':
        return { color: 'bg-purple-500', text: 'Arrived at Pickup', icon: <Ionicons name="location" size={22} color="white" /> };
      case 'picked':
        return { color: 'bg-orange-500', text: 'Customer Picked', icon: <FontAwesome5 name="user" size={20} color="white" /> };
      case 'started':
        return { color: 'bg-green-500', text: 'Ride in Progress', icon: <Ionicons name="flash" size={22} color="white" /> };
      default:
        return { color: 'bg-gray-500', text: 'Unknown Status', icon: <Ionicons name="help-circle" size={22} color="white" /> };
    }
  };

  const callCustomer = async () => {
    try {
      const q = query(collection(db, "users"), where("email", "==", rideData.userId));
      const querySnapshot = await getDocs(q);
      const userDoc = querySnapshot.docs[0]?.data();
      const mobile = userDoc?.mobileNo || userDoc?.phone || null;

      if (mobile) {
        Linking.openURL(`tel:${mobile}`);
      } else {
        Alert.alert('No Number', 'Customer phone number not available');
      }
    } catch (error) {
      console.error('Call customer error:', error);
      Alert.alert('Error', 'Could not retrieve customer number');
    }
  };

  const openMapsToPickup = () => {
    if (!pickupLocation) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${pickupLocation.latitude},${pickupLocation.longitude}`;
    Linking.openURL(url).catch(() => Alert.alert('Error', 'Could not open maps'));
  };

  const openMapsToDropoff = () => {
    if (!dropoffLocation) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${dropoffLocation.latitude},${dropoffLocation.longitude}`;
    Linking.openURL(url).catch(() => Alert.alert('Error', 'Could not open maps'));
  };

  const renderPendingRide = () => (
    <View>
      <View className="flex-row items-center justify-between mb-6">
        <View className="flex-row items-center">
          <View className="bg-amber-500 p-3 rounded-full mr-3">
            <Foundation name="burst-new" size={24} color="white" />
          </View>
          <View>
            <Text className="text-white font-bold text-xl">New Ride Request</Text>
            <Text className="text-gray-400 text-sm">Respond quickly to accept</Text>
          </View>
        </View>
        <View className="bg-amber-500/20 px-3 py-1 rounded-full">
          <Text className="text-amber-400 font-semibold text-xs">PENDING</Text>
        </View>
      </View>

      <View className="bg-gray-800 rounded-2xl p-4 mb-4">
        <View className="flex-row items-start mb-4">
          <View className="bg-green-500 rounded-full w-8 h-8 items-center justify-center mr-3">
            <Ionicons name="location" size={18} color="white" />
          </View>
          <View className="flex-1">
            <Text className="text-gray-400 text-xs font-semibold mb-1">PICKUP</Text>
            <Text className="text-white text-sm" numberOfLines={2}>
              {rideData?.pickup?.address || 'Location not specified'}
            </Text>
          </View>
        </View>

        <View className="flex-row items-start">
          <View className="bg-red-500 rounded-full w-8 h-8 items-center justify-center mr-3">
            <Ionicons name="flag" size={18} color="white" />
          </View>
          <View className="flex-1">
            <Text className="text-gray-400 text-xs font-semibold mb-1">DROPOFF</Text>
            <Text className="text-white text-sm" numberOfLines={2}>
              {rideData?.dropoff?.address || 'Location not specified'}
            </Text>
          </View>
        </View>
      </View>

      <View className="flex-row justify-between mb-6 bg-gray-800 rounded-2xl p-4">
        <View className="items-center flex-1">
          <Text className="text-gray-400 text-xs mb-1">FARE</Text>
          <Text className="text-green-400 font-bold text-lg">₹{rideData?.fare || '0'}</Text>
        </View>
        <View className="w-px bg-gray-700" />
        <View className="items-center flex-1">
          <Text className="text-gray-400 text-xs mb-1">DISTANCE</Text>
          <Text className="text-white font-bold text-lg">
            {rideData?.distance ? rideData.distance.toFixed(1) : '0.0'} km
          </Text>
        </View>
        <View className="w-px bg-gray-700" />
        <View className="items-center flex-1">
          <Text className="text-gray-400 text-xs mb-1">DURATION</Text>
          <Text className="text-white font-bold text-lg">{rideData?.duration || '0'} min</Text>
        </View>
      </View>

      <View className="flex-row space-x-3">
        <TouchableOpacity onPress={rejectRide} className="flex-1 bg-red-500 rounded-2xl py-4 items-center">
          <Ionicons name="close-circle" size={24} color="white" />
          <Text className="text-white font-bold text-base mt-1">Reject</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={acceptRide} className="flex-1 bg-green-500 rounded-2xl py-4 items-center">
          <Ionicons name="checkmark-circle" size={24} color="white" />
          <Text className="text-white font-bold text-base mt-1">Accept</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderAcceptedRide = () => (
    <View>
      <View className="flex-row items-center justify-between mb-6">
        <View className="flex-row items-center">
          <View className="bg-blue-500 p-3 rounded-full mr-3">
            <FontAwesome5 name="car-side" size={22} color="white" />
          </View>
          <View>
            <Text className="text-white font-bold text-xl">Going to Pickup</Text>
            <Text className="text-gray-400 text-sm">Navigate to customer</Text>
          </View>
        </View>
        <TouchableOpacity onPress={callCustomer} className="flex-row items-center bg-green-500 px-4 py-2 rounded-full">
          <Ionicons name="call" size={18} color="white" />
          <Text className="text-white font-semibold ml-2">Call</Text>
        </TouchableOpacity>
      </View>

      <View className="bg-blue-500/10 border border-blue-500/30 p-4 rounded-2xl mb-4">
        <Text className="text-blue-400 text-sm text-center font-semibold">DISTANCE TO PICKUP</Text>
        <Text className="text-blue-400 font-bold text-4xl text-center mt-2">{distanceToPickup.toFixed(2)} km</Text>
      </View>

      <View className="bg-gray-800 rounded-2xl p-4 mb-4">
        <View className="flex-row items-start mb-4">
          <View className="bg-green-500 rounded-full w-8 h-8 items-center justify-center mr-3">
            <Ionicons name="location" size={18} color="white" />
          </View>
          <View className="flex-1">
            <Text className="text-gray-400 text-xs font-semibold mb-1">PICKUP LOCATION</Text>
            <Text className="text-white text-sm" numberOfLines={2}>
              {rideData?.pickup?.address || 'Location not specified'}
            </Text>
          </View>
        </View>

        <View className="flex-row items-start">
          <View className="bg-red-500 rounded-full w-8 h-8 items-center justify-center mr-3">
            <Ionicons name="flag" size={18} color="white" />
          </View>
          <View className="flex-1">
            <Text className="text-gray-400 text-xs font-semibold mb-1">DROPOFF LOCATION</Text>
            <Text className="text-white text-sm" numberOfLines={2}>
              {rideData?.dropoff?.address || 'Location not specified'}
            </Text>
          </View>
        </View>
      </View>

      <TouchableOpacity
        onPress={openMapsToPickup}
        className="bg-blue-500/20 border border-blue-500 rounded-2xl py-3 mb-4 flex-row items-center justify-center"
      >
        <MaterialIcons name="directions" size={20} color="#3B82F6" />
        <Text className="text-blue-400 font-semibold ml-2">Open in Maps</Text>
      </TouchableOpacity>

      <TouchableOpacity
        className={`py-4 rounded-2xl ${distanceToPickup > 0.1 ? 'bg-gray-700' : 'bg-purple-500'}`}
        onPress={arrivedAtPickup}
        disabled={distanceToPickup > 0.1}
      >
        <Text className="text-white text-center font-bold text-base">
          {distanceToPickup > 0.1 ? `Arriving in ${(distanceToPickup * 2).toFixed(0)} min` : "I've Arrived"}
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderArrivedRide = () => (
    <View>
      <View className="flex-row items-center justify-between mb-6">
        <View className="flex-row items-center">
          <View className="bg-purple-500 p-3 rounded-full mr-3">
            <Ionicons name="location" size={22} color="white" />
          </View>
          <View>
            <Text className="text-white font-bold text-xl">Arrived at Pickup</Text>
            <Text className="text-gray-400 text-sm">Waiting for customer</Text>
          </View>
        </View>
        <TouchableOpacity onPress={callCustomer} className="flex-row items-center bg-green-500 px-4 py-2 rounded-full">
          <Ionicons name="call" size={18} color="white" />
          <Text className="text-white font-semibold ml-2">Call</Text>
        </TouchableOpacity>
      </View>

      <View className="bg-purple-500/10 border border-purple-500/30 p-4 rounded-2xl mb-4">
        <Text className="text-purple-400 text-sm text-center font-semibold">READY FOR PICKUP</Text>
        <Text className="text-purple-400 font-bold text-2xl text-center mt-2">Customer is arriving</Text>
      </View>

      {!showOtpCard ? (
        <TouchableOpacity className={`${otploading?"bg-orange-800":"bg-orange-500"} py-4 rounded-2xl`} disabled={otploading} onPress={pickCustomer} >
          <Text className="text-white text-center font-bold text-base">{otploading? "Otp Sending...":"Pick Customer"}</Text>
        </TouchableOpacity>
      ) : (
        <View>
          <Text className="text-lg font-bold text-orange-400 mb-3 text-center">Verify OTP</Text>
          <Text className="text-gray-400 mb-4 text-center text-sm">Ask the customer for their 6-digit OTP code</Text>

          <TextInput
            className="border-2 border-orange-500 rounded-xl p-4 text-center mb-4 bg-gray-800 text-white"
            style={{ fontSize: 32, fontWeight: 'bold', letterSpacing: 8 }}
            placeholder="000000"
            placeholderTextColor="#666"
            keyboardType="number-pad"
            maxLength={6}
            value={enteredOtp}
            onChangeText={setEnteredOtp}
            autoFocus
          />

          {otperror ? <Text className="text-red-500 mb-4 font-bold text-center">{otperror}</Text> : null}

          <View className="flex-row" style={{ gap: 12 }}>
            <TouchableOpacity
              className="flex-1 bg-gray-700 py-4 rounded-2xl"
              onPress={() => {
                setShowOtpCard(false);
                setEnteredOtp('');
                setotperror('');
              }}
            >
              <Text className="text-white text-center font-bold text-base">Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-1 bg-green-500 py-4 rounded-2xl"
              onPress={handleOtpVerification}
            >
              <Text className="text-white text-center font-bold text-base">Verify & Start</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );

  const renderStartedRide = () => (
    <View>
      <View className="flex-row items-center justify-between mb-6">
        <View className="flex-row items-center">
          <View className="bg-green-500 p-3 rounded-full mr-3">
            <Ionicons name="flash" size={22} color="white" />
          </View>
          <View>
            <Text className="text-white font-bold text-xl">Ride in Progress</Text>
            <Text className="text-gray-400 text-sm">Taking customer to destination</Text>
          </View>
        </View>
      </View>

      <View className="bg-green-500/10 border border-green-500/30 p-4 rounded-2xl mb-4">
        <Text className="text-green-400 text-sm text-center font-semibold">DISTANCE TO DROPOFF</Text>
        <Text className="text-green-400 font-bold text-4xl text-center mt-2">{distanceToDropoff.toFixed(2)} km</Text>
      </View>

      <View className="bg-gray-800 rounded-2xl p-4 mb-4">
        <View className="flex-row items-start mb-4">
          <View className="bg-red-500 rounded-full w-8 h-8 items-center justify-center mr-3">
            <Ionicons name="flag" size={18} color="white" />
          </View>
          <View className="flex-1">
            <Text className="text-gray-400 text-xs font-semibold mb-1">DESTINATION</Text>
            <Text className="text-white text-sm" numberOfLines={2}>
              {rideData?.dropoff?.address || 'Location not specified'}
            </Text>
          </View>
        </View>

        <View className="flex-row justify-between items-center bg-gray-700 p-3 rounded-xl">
          <Text className="text-gray-400 font-semibold">Total Fare</Text>
          <Text className="text-green-400 font-bold text-lg">₹{rideData?.fare || '0'}</Text>
        </View>
      </View>

      <TouchableOpacity
        onPress={openMapsToDropoff}
        className="bg-green-500/20 border border-green-500 rounded-2xl py-3 mb-4 flex-row items-center justify-center"
      >
        <MaterialIcons name="directions" size={20} color="#10B981" />
        <Text className="text-green-400 font-semibold ml-2">Open in Maps</Text>
      </TouchableOpacity>

      <TouchableOpacity
        className="bg-blue-500 py-4 rounded-2xl"
        onPress={completeRide}
      >
        <Text className="text-white text-center font-bold text-base">Complete Ride</Text>
      </TouchableOpacity>
    </View>
  );

  const renderCollapsedView = () => {
    const statusConfig = getStatusConfig();
    return (
      <View className="py-2">
        <View className="flex-row items-center justify-between px-6">
          <View className="flex-row items-center flex-1">
            {rideStatus ? (
              <>
                <View className={`${statusConfig.color} p-2 rounded-full`}>
                  {statusConfig.icon}
                </View>
                <View className="flex-1 ml-3">
                  <Text className="text-white font-bold text-base">{statusConfig.text}</Text>
                  {rideData && (
                    <Text className="text-gray-400 text-sm">
                      ₹{rideData.fare || '0'} • {rideData.distance ? rideData.distance.toFixed(1) : '0.0'} km
                    </Text>
                  )}
                </View>
                {rideStatus !== 'pending' && (
                  <TouchableOpacity onPress={callCustomer} className="flex-row items-center bg-green-500 px-4 py-2 rounded-full">
                    <Ionicons name="call" size={18} color="white" />
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <Text className="text-gray-400 text-lg text-center w-full font-semibold">No Active Rides</Text>
            )}
          </View>
        </View>
      </View>
    );
  };

  const renderNoRides = () => {
    return (
      <View className="items-center justify-center py-8">
        <View className="bg-blue-500/20 p-6 rounded-full mb-4">
          <Ionicons name="car-sport" size={48} color="#3B82F6" />
        </View>
        <Text className="text-2xl font-bold text-white mb-2">No Active Rides</Text>
        <Text className="text-gray-400 text-center mb-6 text-sm px-4">
          You're online and ready to accept ride requests. We'll notify you when a new ride comes in.
        </Text>
        <TouchableOpacity
          className="bg-blue-500 py-3 px-8 rounded-xl"
          onPress={() => {
            lastProcessedRideId.current = null;
            lastProcessedStatus.current = null;
            alertsShown.current.clear();
            listenToPendingRides();
          }}
        >
          <Text className="text-white font-bold text-base">Refresh Status</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const statusConfig = getStatusConfig();

  return (
    <View className="flex-1 bg-blue-500/20">

      {loading ? (
        <View className="flex-1 items-center justify-center bg-black px-6">
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text className="text-white mt-4 text-lg">Loading rides...</Text>
          <Text className="text-gray-400 mt-2 text-sm text-center">
            Getting your location and connecting...
          </Text>
          
          {loadingError ? (
            <View className="mt-6">
              <Text className="text-red-400 text-center mb-4">{loadingError}</Text>
              <TouchableOpacity className="bg-blue-500 py-3 px-6 rounded-xl" onPress={() => { setLoading(true); setLoadingError(''); getCurrentLocation(); if (drivermail) listenToPendingRides();}} >
                <Text className="text-white font-bold text-center">Retry</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      ) : (
        <KeyboardAvoidingView behavior="padding"  className="flex-1">
          <View className="flex-1 bg-black">
            <MapView 
              ref={mapRef} 
              provider={PROVIDER_GOOGLE}
              style={{ flex: 1 }} 
              initialRegion={driverLocation || defaultRegion}
              showsUserLocation={true}
              showsMyLocationButton={true}
              loadingEnabled={true}
              loadingIndicatorColor="#3B82F6"
              loadingBackgroundColor="#000000"
            >
              {driverLocation && (
                <Marker coordinate={driverLocation} title="Your Location">
                  <View className="bg-blue-500 p-2 rounded-full">
                    <Ionicons name="car" size={20} color="white" />
                  </View>
                </Marker>
              )}

              {pickupLocation && rideStatus !== 'picked' && rideStatus !== 'started' && (
                <Marker coordinate={pickupLocation} title="Pickup Location">
                  <View className="bg-green-500 p-3 rounded-full">
                    <Ionicons name="location" size={24} color="white" />
                  </View>
                </Marker>
              )}

              {dropoffLocation && (rideStatus === 'picked' || rideStatus === 'started') && (
                <Marker coordinate={dropoffLocation} title="Dropoff Location">
                  <View className="bg-red-500 p-3 rounded-full">
                    <Ionicons name="flag" size={24} color="white" />
                  </View>
                </Marker>
              )}

              {/* Route Polyline */}
              {routeCoordinates.length > 0 && (
                <Polyline
                  coordinates={routeCoordinates}
                  strokeColor="#3B82F6"
                  strokeWidth={5}
                  lineCap="round"
                  lineJoin="round"
                />
              )}

              {/* Simple straight line fallback if route not available */}
              {routeCoordinates.length === 0 && driverLocation && pickupLocation && rideStatus !== 'picked' && rideStatus !== 'started' && (
                <Polyline coordinates={[driverLocation, pickupLocation]} strokeColor="#3B82F6" strokeWidth={4} />
              )}

              {routeCoordinates.length === 0 && driverLocation && dropoffLocation && (rideStatus === 'picked' || rideStatus === 'started') && (
                <Polyline coordinates={[driverLocation, dropoffLocation]} strokeColor="#10B981" strokeWidth={4} />
              )}
            </MapView>

            {routeLoading && (
              <View className="absolute top-20 left-0 right-0 items-center">
                <View className="bg-black/80 px-4 py-2 rounded-full flex-row items-center">
                  <ActivityIndicator size="small" color="#3B82F6" />
                  <Text className="text-white ml-2 text-sm font-semibold">Loading route...</Text>
                </View>
              </View>
            )}

            {rideStatus && (
              <View className="absolute top-2 left-20 right-20">
                <View className={`${statusConfig.color} px-6 py-3 rounded-2xl flex-row items-center shadow-lg`}>
                  {statusConfig.icon}
                  <View className="flex-1 ml-3">
                    <Text className="text-white font-bold text-base">{statusConfig.text}</Text>
                  </View>
                  {rideData && (
                    <View className="bg-black/30 px-3 py-1 rounded-full">
                      <Text className="text-white font-bold text-sm">₹{rideData.fare || '0'}</Text>
                    </View>
                  )}
                </View>
              </View>
            )}

            {sharedLocation && (
              <View className="absolute top-28 right-4 z-50">
                <TouchableOpacity onPress={() => { console.log("🧹 Clearing shared location"); setPickupLocation(null); setSharedLocation(null);
                    mapRef.current?.animateToRegion({
                      latitude: driverLocation?.latitude || defaultRegion.latitude,
                      longitude: driverLocation?.longitude || defaultRegion.longitude,
                      latitudeDelta: 0.05,
                      longitudeDelta: 0.05,
                    });
                  }}
                  className="border-2 border-red-600 bg-gray-600/10 w-10 h-10 rounded-full items-center justify-center shadow-lg" >
                  <Ionicons name="close" size={20} color="red" />
                </TouchableOpacity>
              </View>
            )}

            <Animated.View className="bg-gray-900 rounded-t-3xl border-t-2 border-gray-800" style={{  height: panelHeight,  position: 'absolute',  bottom: 0,  left: 0,  right: 0,  shadowColor: '#000',  shadowOffset: { width: 0, height: -4 },  shadowOpacity: 0.3,  shadowRadius: 12,  elevation: 10,}} >
              <View {...panResponder.panHandlers} className="items-center py-3">
                <TouchableOpacity onPress={togglePanel} className="py-2 px-20">
                  <Entypo name={isPanelExpanded ? "chevron-thin-down" : "chevron-thin-up"} size={24} color="gray" />
                </TouchableOpacity>
              </View>

              {!isPanelExpanded && renderCollapsedView()}

              {isPanelExpanded && (
                <ScrollView showsVerticalScrollIndicator={false} className="flex-1 px-6" contentContainerStyle={{ paddingBottom: 20 }}>
                  {rideData ? (
                    <>
                      {rideStatus === 'pending' && renderPendingRide()}
                      {rideStatus === 'accepted' && renderAcceptedRide()}
                      {rideStatus === 'arrived' && renderArrivedRide()}
                      {(rideStatus === 'picked' || rideStatus === 'started') && renderStartedRide()}
                    </>
                  ) : (
                    renderNoRides()
                  )}
                </ScrollView>
              )}
            </Animated.View>
          </View>
        </KeyboardAvoidingView>
      )}

      <Modal visible={showPaymentModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowPaymentModal(false)}>
        <View className="flex-1 bg-gray-900">
          <Payment rideData={rideData} onPaymentSuccess={handlePaymentSuccess} onClose={() => setShowPaymentModal(false)} />
        </View>
      </Modal>
    </View>
  );
};

export default RideAcceptScreen;