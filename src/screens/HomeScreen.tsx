// src/screens/HomeScreen.tsx - FIXED
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Animated, RefreshControl, AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Location from 'expo-location';
import { Picker } from '@react-native-picker/picker';
import { Ionicons, MaterialIcons, MaterialCommunityIcons, Feather } from '@expo/vector-icons';
import NetInfo from '@react-native-community/netinfo';
import { db } from '../../firebase_confing/firebase';
import { useDriverName } from '../hooks/useDriverEmail';
import PendingRideModal from '../components/PendingRideModal';
import { deleteField, doc, getDoc, onSnapshot, setDoc, updateDoc } from '@react-native-firebase/firestore';
import messaging from "@react-native-firebase/messaging";

type DriverStatus = 'online' | 'offline' | 'busy';

const HomeScreen = () => {
  const [isConnected, setIsConnected] = useState(true);
  const [driverStatus, setDriverStatus] = useState<DriverStatus>('offline');
  const [isLoadingOnline, setIsLoadingOnline] = useState(false);
  const [vehicle, setVehicle] = useState<any | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState<any>({ type: 'Car', model: '', plateNumber: '', color: '', capacity: '4' });
  const [driverEmail, setDriverEmail] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const locationSubscriptionRef = useRef<Location.LocationSubscription | null>(null);
  const statusUnsubscribeRef = useRef<(() => void) | null>(null);
  const isTogglingRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);
  
  const driver = useDriverName();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  
  const rateCard: Record<string, number> = { Bike: 10, Car: 30, Auto: 15 };
  const capacityMap: Record<string, number> = { Bike: 1, Auto: 3, Car: 4 };

  // Cleanup function to stop location tracking and set offline
  const cleanupAndSetOffline = useCallback(async () => {
    if (!driverEmail) return;

    try {
      // Stop location tracking
      if (locationSubscriptionRef.current) {
        locationSubscriptionRef.current.remove();
        locationSubscriptionRef.current = null;
      }

      // Update Firestore status to offline
      const ref = doc(db, 'uper_drivers', driverEmail);
      await updateDoc(ref, {  status: 'offline',  timestamp: new Date() });
      
      setDriverStatus('offline');
    } catch (error) {
      console.error('Cleanup error:', error);
    }
  }, [driverEmail]);

  // Network listener
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = !!state.isConnected;
      setIsConnected(online);
      if (!online && driverStatus === 'online') {
        Alert.alert('Connection Lost', 'You are now offline. Rides cannot be accepted.');
        cleanupAndSetOffline();
      }
    });
    return () => unsubscribe();
  }, [driverStatus, cleanupAndSetOffline]);

  // Load driver email
// ✅ 1️⃣ First effect: load driverEmail
useEffect(() => {
  const loadDriverEmail = async () => {
    try {
      const storedUser = await SecureStore.getItemAsync('user');
      if (storedUser) {
        const user = JSON.parse(storedUser);
        if (user?.email) setDriverEmail(user.email);
      }
    } catch (error) {
      console.error('Error loading email:', error);
    }
  };
  loadDriverEmail();
}, []);

// ✅ 2️⃣ Second effect: update FCM token only after email is set
useEffect(() => {
  if (!driverEmail) return;

  const updateFcmToken = async () => {
    try {
      const fcmToken = await messaging().getToken();
      const driverRef = doc(db, "uper_drivers", driverEmail);
      const snap = await getDoc(driverRef);
        if (snap.exists()) {
          await updateDoc(driverRef, { driverFcmToken: fcmToken, updatedAt: new Date() });
        } else {
          await setDoc(driverRef, { driverFcmToken: fcmToken, updatedAt: new Date() }, { merge: true });
        }
      console.log("✅ driverFcmToken updated successfully", fcmToken);
    } catch (tokenError) {
      console.error("⚠️ Error generating FCM token:", tokenError);
    }
  };

  updateFcmToken();
}, [driverEmail]);


  // Firestore status listener
  useEffect(() => {
    if (!driverEmail) return;
    
    const driverRef = doc(db, 'uper_drivers', driverEmail);
    const unsubscribe = onSnapshot(
      driverRef,
      (docSnap) => {
        if (docSnap.exists() && !isTogglingRef.current) {
          const data:any = docSnap.data();
          const status = data.status as DriverStatus;
          if (status && status !== driverStatus) {
            setDriverStatus(status);
            
            // If status changed to offline externally, stop location tracking
            if (status === 'offline' && locationSubscriptionRef.current) {
              locationSubscriptionRef.current.remove();
              locationSubscriptionRef.current = null;
            }
          }
        }
      },
      (error) => {
        console.error('Status listener error:', error);
      }
    );

    statusUnsubscribeRef.current = unsubscribe;
    return () => unsubscribe();
  }, [driverEmail, driverStatus]);


  // Cleanup on component unmount
  useEffect(() => {
    return () => {
      if (locationSubscriptionRef.current) {
        locationSubscriptionRef.current.remove();
        locationSubscriptionRef.current = null;
      }
      if (statusUnsubscribeRef.current) {
        statusUnsubscribeRef.current();
        statusUnsubscribeRef.current = null;
      }
    };
  }, []);

  // Load vehicle from Firestore
  const loadVehicleFromFirebase = useCallback(async () => {
    if (!driverEmail) {
      setIsLoading(false);
      return;
    }
    
    try {
      setIsLoading(true);
      const driverRef = doc(db, 'uper_drivers', driverEmail);
      const snap = await getDoc(driverRef);
      
      if (snap.exists()) {
        const data:any = snap.data();
        setVehicle(data.vehicle || null);
        setDriverStatus((data.status as DriverStatus) || 'offline');
      } else {
        setVehicle(null);
        setDriverStatus('offline');
      }
    } catch (e) {
      console.error('Load vehicle error:', e);
      Alert.alert('Error', 'Failed to load vehicle data');
    } finally {
      setIsLoading(false);
    }
  }, [driverEmail]);

  useEffect(() => {
    loadVehicleFromFirebase();
  }, [loadVehicleFromFirebase]);

  // Animations
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 800, useNativeDriver: true }),
    ]).start();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadVehicleFromFirebase();
    setRefreshing(false);
  }, [loadVehicleFromFirebase]);


  // Toggle online status - FIXED
  const toggleOnlineStatus = async () => {
    if (!isConnected) {
      Alert.alert('No Internet', 'Please connect to the internet first.');
      return;
    }
    
    if (!vehicle && driverStatus === 'offline') {
      Alert.alert('Vehicle Required', 'Please add your vehicle details first.');
      return;
    }
    
    if (!driverEmail) {
      Alert.alert('Error', 'User information is missing.');
      return;
    }
    
    if (driverStatus === 'busy') {
      Alert.alert('Busy', 'Please complete the current ride first.');
      return;
    }

    const ref = doc(db, 'uper_drivers', driverEmail);
    
    try {
      setIsLoadingOnline(true);
      isTogglingRef.current = true;

      if (driverStatus === 'offline') {
        // Going online
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'Location access is required to go online.');
          setIsLoadingOnline(false);
          isTogglingRef.current = false;
          return;
        }

        // Get initial location
        const initialLocation = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });

        // Set status to online with initial location
        await setDoc(
          ref,
          {
            status: 'online',
            location: { latitude: initialLocation.coords.latitude, longitude: initialLocation.coords.longitude,},
            timestamp: new Date(),
          },
          { merge: true }
        );

        // Start watching position
        const subscription = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 0,},
          async (location) => {
            try {
              await updateDoc(ref, { location: { latitude: location.coords.latitude, longitude: location.coords.longitude,}, timestamp: new Date(),});
            } catch (error) {
              console.error('Location update error:', error);
            }
          }
        );

        locationSubscriptionRef.current = subscription;
        setDriverStatus('online');
        Alert.alert('Success', 'You are now online and ready to accept rides.');
      } else {
        // Going offline
        await cleanupAndSetOffline();
        Alert.alert('Success', 'You are now offline.');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to update status. Please try again.');
    } finally {
      setIsLoadingOnline(false);
      isTogglingRef.current = false;
    }
  };

  // Update capacity when type changes
  useEffect(() => {
    if (showForm) {
      const capacity = capacityMap[formData.type] || 4;
      setFormData((prev: any) => ({ ...prev, capacity: String(capacity) }));
    }
  }, [formData.type, showForm]);

  // Save vehicle
  const saveVehicle = useCallback(async () => {
    if (!formData.type || !formData.model || !formData.plateNumber || !formData.color || !formData.capacity) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (!driverEmail) {
      Alert.alert('Error', 'User information not available');
      return;
    }

    try {
      setIsSaving(true);
      const driverRef = doc(db, 'uper_drivers', driverEmail);
      const pricePerKm = rateCard[formData.type as keyof typeof rateCard] ?? 30;
      const vehicleWithPrice = { ...formData, price: pricePerKm };

      await setDoc( driverRef,
        {
          vehicle: vehicleWithPrice,
          email: driverEmail,
          timestamp: new Date(),
          name: `${driver?.firstName ?? ''} ${driver?.lastName ?? ''}`.trim(),
          location: { latitude: 9.7273573, longitude: 77.2776846 },
        }, { merge: true }
      );

      setVehicle(vehicleWithPrice);
      setShowForm(false);
      Alert.alert('Success', `Vehicle saved successfully. Rate: ₹${pricePerKm}/km`);
    } catch (error) {
      console.error('Save vehicle error:', error);
      Alert.alert('Error', 'Failed to save vehicle details');
    } finally {
      setIsSaving(false);
    }
  }, [formData, driverEmail, driver, rateCard]);

  const editVehicle = useCallback(() => {
    if (vehicle) {
      setFormData({
        type: vehicle.type,
        model: vehicle.model,
        plateNumber: vehicle.plateNumber,
        color: vehicle.color,
        capacity: vehicle.capacity,
        price: vehicle.price,
      });
      setShowForm(true);
    }
  }, [vehicle]);

  const deleteVehicle = useCallback(() => {
    Alert.alert('Delete Vehicle', 'Are you sure you want to delete?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!driverEmail) {
            Alert.alert('Error', 'User info not available');
            return;
          }

          try {
            const driverRef = doc(db, 'uper_drivers', driverEmail);
            await updateDoc(driverRef, { vehicle: deleteField() });
            setVehicle(null);
            setFormData({ type: 'Car', model: '', plateNumber: '', color: '', capacity: '4' });
            Alert.alert('Success', 'Vehicle deleted successfully');
          } catch (error) {
            console.error('Delete error:', error);
            Alert.alert('Error', 'Failed to delete vehicle');
          }
        },
      },
    ]);
  }, [driverEmail]);

  const getVehicleIcon = (type: string = '', size = 24, color = '#3B82F6') => {
    const lowerType = type.toLowerCase();
    if (lowerType === 'bike') {
      return <MaterialCommunityIcons name="motorbike" size={size} color={color} />;
    } else if (lowerType === 'car') {
      return <MaterialIcons name="directions-car" size={size} color={color} />;
    } else if (lowerType === 'auto') {
      return <MaterialCommunityIcons name="rickshaw" size={size} color={color} />;
    }
    return <MaterialIcons name="directions-car" size={size} color={color} />;
  };

  // Get status config
  const getStatusConfig = () => {
    switch (driverStatus) {
      case 'online':
        return {
          color: 'bg-green-500',
          textColor: 'text-green-400',
          borderColor: 'border-green-0',
          bgLight: 'bg-gray-900',
          label: 'ONLINE',
          description: 'Ready for rides',
          icon: <Ionicons name="checkmark-circle" size={20} color="#10B981" />,
        };
      case 'busy':
        return {
          color: 'bg-orange-500',
          textColor: 'text-orange-400',
          borderColor: 'border-orange-0',
          bgLight: 'bg-orange-500/10',
          label: 'BUSY',
          description: 'On a ride',
          icon: <Ionicons name="car-sport" size={20} color="#F97316" />,
        };
      case 'offline':
      default:
        return {
          color: 'bg-red-500',
          textColor: 'text-red-400',
          borderColor: 'border-red-0',
          bgLight: 'bg-red-500/10',
          label: 'OFFLINE',
          description: 'Not accepting rides',
          icon: <Ionicons name="close-circle" size={20} color="#EF4444" />,
        };
    }
  };

  const statusConfig = getStatusConfig();

const StatusCard = ({ title, value, icon }: any) => (
  <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }} className="bg-gray-900 rounded-2xl p-4 flex-1">
    <View className="flex-row items-center justify-between mb-2">
      <Text className="text-gray-400 text-xs font-medium">{title}</Text>
      {icon}
    </View>
    <Text className="text-white text-lg font-bold">{value}</Text>
  </Animated.View>
);


  const RateCardItem = ({ type, rate, icon }: any) => (
    <View key={type} className="flex-row justify-between items-center py-4 border-b border-gray-800 last:border-b-0">
      <View className="flex-row items-center flex-1">
        {icon}
        <Text className="text-white text-base ml-3">{type}</Text>
      </View>
      <Text className="text-blue-400 font-bold text-lg">₹{rate}/km</Text>
    </View>
  );

  return (
    <View className="flex-1 bg-black">

      {/* Enhanced Header with Status */}
      <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }} className="px-6 pt-6 pb-4">
        <View className="flex-row justify-between items-center mb-4">
          <View className="flex-1">
            <Text className="text-2xl font-bold text-white mb-1">Driver Dashboard</Text>
            <Text className="text-gray-500 text-sm">Welcome back, {driver?.firstName || 'Driver'}!</Text>
          </View>
          <TouchableOpacity onPress={onRefresh} disabled={refreshing} className="w-10 h-10 bg-gray-800 rounded-full items-center justify-center">
            <Ionicons name="refresh" size={20} color={refreshing ? '#6B7280' : 'white'} />
          </TouchableOpacity>
        </View>

        {/* Status Banner */}
        <View className={`${statusConfig.bgLight} ${statusConfig.borderColor} border-2 rounded-2xl p-4`}>
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center flex-1">
              <View className={`p-2 rounded-full mr-3`}>
                {statusConfig.icon}
              </View>
              <View className="flex-1">
                <View className="flex-row items-center">
                  <Text className={`${statusConfig.textColor} font-bold text-lg`}>{statusConfig.label}</Text>
                  {driverStatus === 'busy' && (
                    <View className="ml-2 bg-orange-500/20 px-2 py-0.5 rounded-full">
                      <Text className="text-orange-400 text-xs font-semibold">IN RIDE</Text>
                    </View>
                  )}
                </View>
                <Text className="text-gray-400 text-sm mt-0.5">{statusConfig.description}</Text>
              </View>
            </View>
            <TouchableOpacity  onPress={toggleOnlineStatus} disabled={isLoadingOnline || isSaving || (!vehicle && driverStatus === 'offline') || driverStatus === 'busy'} 
              className={`w-12 h-6 rounded-full ${driverStatus === 'online' ? 'bg-green-500' : driverStatus === 'busy' ? 'bg-orange-500' : 'bg-gray-700'} justify-center px-1`} >
              {isLoadingOnline ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <View style={{ alignSelf: driverStatus === 'online' ? 'flex-end' : driverStatus === 'busy' ? 'center' : 'flex-start'}} className="w-4 h-4 rounded-full bg-white" />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>

      <ScrollView  className="flex-1"  showsVerticalScrollIndicator={false}  refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3B82F6" colors={['#3B82F6']}  />}>
        {/* Network Status */}
        {!isConnected && (
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }} className="px-6 mb-4">
            <View className="bg-red-500/10 border border-red-500 rounded-2xl p-4 flex-row items-center">
              <MaterialIcons name="wifi-off" size={20} color="#EF4444" />
              <Text className="text-red-400 text-sm font-semibold ml-3 flex-1">No Internet Connection</Text>
            </View>
          </Animated.View>
        )}

        {/* Quick Stats */}
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }} className="px-6 mb-6 items-center">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 2 }}>
          <View className="flex-row justify-between gap-2 w-screen">
            <StatusCard  key="status-card"  title="Status"  value={statusConfig.label}  icon={statusConfig.icon}/>
            <StatusCard  key="vehicle-card"  title="Vehicle"  value={vehicle ? 'Added' : 'Required'}  icon={<MaterialIcons name={vehicle ? 'check-circle' : 'error-outline'} size={16} color={vehicle ? '#10B981' : '#F59E0B'} />}/>
            <StatusCard  key="network-card"  title="Network"  value={isConnected ? 'Connected' : 'Offline'}  icon={<Feather name={isConnected ? 'wifi' : 'wifi-off'} size={16} color={isConnected ? '#10B981' : '#EF4444'} />}/>
          </View>
          </ScrollView>
        </Animated.View>

        {/* Add Vehicle CTA */}
        {!vehicle && !showForm && (
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }} className="px-6 mb-6">
            <TouchableOpacity className="bg-gradient-to-r from-gray-900 to-gray-800 rounded-2xl p-6 items-center border border-gray-700" onPress={() => setShowForm(true)}>
              <View className="bg-blue-500/10 p-4 rounded-full mb-3">
                <MaterialIcons name="add-circle-outline" size={32} color="#3B82F6" />
              </View>
              <Text className="text-white font-bold text-lg mb-1">Add Vehicle Details</Text>
              <Text className="text-gray-400 text-sm text-center">Required to start accepting ride requests</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Vehicle Form */}
        {showForm && (
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }} className="px-6 mb-6">
            <View className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-2xl p-6 border border-gray-700">
              <View className="flex-row items-center justify-between mb-6">
                <Text className="text-white font-bold text-xl">{vehicle ? 'Edit Vehicle' : 'Add Vehicle'}</Text>
                <View className="flex-row items-center bg-blue-500/10 px-3 py-1 rounded-full">
                  <Text className="text-blue-400 text-sm font-semibold">₹{rateCard[formData.type as keyof typeof rateCard]}/km</Text>
                </View>
              </View>

              <View className="space-y-4">
                <View>
                  <Text className="text-gray-400 text-sm font-medium mb-2">Vehicle Type</Text>
                  <View className="bg-gray-800 rounded-2xl border border-gray-700">
                    <Picker  selectedValue={formData.type}  onValueChange={(itemValue) => setFormData({ ...formData, type: String(itemValue) })}  style={{ color: 'white' }}  dropdownIconColor="white"  enabled={!isSaving}>
                      <Picker.Item label="Car (₹30/km)" value="Car" />
                      <Picker.Item label="Bike (₹10/km)" value="Bike" />
                      <Picker.Item label="Auto (₹15/km)" value="Auto" />
                    </Picker>
                  </View>
                </View>

                <View>
                  <Text className="text-gray-400 text-sm font-medium mb-2">Vehicle Model</Text>
                  <TextInput  placeholder="e.g., Toyota Camry"  placeholderTextColor="#6B7280"  value={formData.model}  editable={!isSaving}
                    onChangeText={(text) => setFormData({ ...formData, model: text })} className="bg-gray-800 rounded-2xl px-4 py-3 text-white border border-gray-700"/>
                </View>

                <View>
                  <Text className="text-gray-400 text-sm font-medium mb-2">Number Plate</Text>
                  <TextInput  placeholder="e.g., TN01AB0001"  placeholderTextColor="#6B7280"  value={formData.plateNumber} onChangeText={(text) => setFormData({ ...formData, plateNumber: text.toUpperCase() })}  autoCapitalize="characters" className="bg-gray-800 rounded-2xl px-4 py-3 text-white border border-gray-700"  editable={!isSaving}/>
                </View>

                <View>
                  <Text className="text-gray-400 text-sm font-medium mb-2">Color</Text>
                  <TextInput  placeholder="e.g., White, Black, Red"  placeholderTextColor="#6B7280"  value={formData.color}  editable={!isSaving}
                    onChangeText={(text) => setFormData({ ...formData, color: text })} className="bg-gray-800 rounded-2xl px-4 py-3 text-white border border-gray-700" />
                </View>

                <View>
                  <Text className="text-gray-400 text-sm font-medium mb-2">Capacity</Text>
                  <TextInput  placeholder={`Auto-set to ${capacityMap[formData.type] || ''} seats`}  placeholderTextColor="#6B7280"  value={String(formData.capacity)} editable={false} 
                    className="bg-gray-700 rounded-2xl px-4 py-3 text-gray-400 border border-gray-600" />
                  <Text className="text-gray-500 text-xs mt-1">Capacity is automatically set based on vehicle type</Text>
                </View>

                <View className="flex-row space-x-3 pt-2">
                  <TouchableOpacity  className="flex-1 bg-gray-700 rounded-2xl py-4 items-center"  onPress={() => setShowForm(false)}  disabled={isSaving}>
                    <Text className="text-white font-semibold">Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity className="flex-1 bg-blue-500 rounded-2xl py-4 items-center" onPress={saveVehicle} disabled={isSaving} >
                    {isSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-white font-semibold">{vehicle ? 'Update' : 'Save'}</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Animated.View>
        )}

        {/* Vehicle Display */}
        {vehicle && !showForm && (
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }} className="px-6 mb-6">
            <View className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-2xl p-6 border border-gray-700">
              <View className="flex-row justify-between items-center mb-6">
                <View className="flex-row items-center">
                  {getVehicleIcon(vehicle.type)}
                  <Text className="text-white font-bold text-xl ml-3">Vehicle Details</Text>
                </View>
                <View className="flex-row space-x-2">
                  <TouchableOpacity className="bg-blue-500 rounded-full w-10 h-10 items-center justify-center" onPress={editVehicle}>
                    <Ionicons name="pencil" size={18} color="white" />
                  </TouchableOpacity>
                  <TouchableOpacity className="bg-red-500 rounded-full w-10 h-10 items-center justify-center ml-3" onPress={deleteVehicle}>
                    <Ionicons name="trash" size={18} color="white" />
                  </TouchableOpacity>
                </View>
              </View>

              <View className="space-y-4">
                {[
                  { label: 'Vehicle Type', value: vehicle.type },
                  { label: 'Model', value: vehicle.model },
                  { label: 'Number Plate', value: vehicle.plateNumber },
                  { label: 'Color', value: vehicle.color },
                  { label: 'Capacity', value: `${vehicle.capacity} seats` },
                ].map((item, index) => (
                  <View key={`vehicle-detail-${index}`} className="flex-row justify-between items-center py-2 border-b border-gray-800 last:border-b-0">
                    <Text className="text-gray-400 text-sm">{item.label}</Text>
                    <Text className="text-white font-semibold">{item.value}</Text>
                  </View>
                ))}

                {/* Rate Display */}
                <View className="bg-green-500/10 border border-blue-500 rounded-xl p-4 mt-2">
                  <View className="flex-row justify-between items-center">
                    <Text className="text-blue-400 font-semibold">Current Rate</Text>
                    <Text className="text-blue-400 font-bold text-lg">₹{vehicle.price ?? rateCard[vehicle.type as keyof typeof rateCard]}/km</Text>
                  </View>
                </View>
              </View>
            </View>
          </Animated.View>
        )}

        {/* Rate Card */}
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }} className="px-6 mb-6">
          <View className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-2xl p-6 border border-gray-700">
            <View className="flex-row items-center mb-4">
              <Ionicons name="pricetag" size={20} color="#3B82F6" />
              <Text className="text-white font-bold text-xl ml-2">Rate Card</Text>
            </View>

            <View className="space-y-1">
              <RateCardItem type="Bike (1 seat)" rate={10} icon={<MaterialCommunityIcons name="motorbike" size={24} color="#f22267" />} />
              <RateCardItem type="Auto (3 seats)" rate={15} icon={<MaterialCommunityIcons name="rickshaw" size={24} color="#F59E0B" />} />
              <RateCardItem type="Car (4 seats)" rate={30} icon={<MaterialIcons name="directions-car" size={24} color="#3B82F6" />} />
            </View>
          </View>
        </Animated.View>

        {/* Support Card */}
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }} className="px-6 pb-8">
          <View className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-2xl p-6 border border-gray-700">
            <View className="flex-row items-center mb-3">
              <Ionicons name="help-buoy" size={20} color="#3B82F6" />
              <Text className="text-white font-bold text-xl ml-2">Need Help?</Text>
            </View>
            <Text className="text-gray-400 text-sm mb-4">24/7 dedicated support for our driver partners</Text>
            <TouchableOpacity className="bg-blue-500 rounded-2xl py-4 items-center">
              <Text className="text-white font-semibold text-lg">Contact Support</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>

        <PendingRideModal />

        {isLoading && (
          <View className="absolute top-0 left-0 right-0 bottom-0 bg-black/80 justify-center items-center z-50">
            <View className="flex-row items-center">
              <ActivityIndicator size="large" color="#3B82F6" />
              <Text className="text-white ml-3 text-lg font-semibold">
                Loading...
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

export default HomeScreen;