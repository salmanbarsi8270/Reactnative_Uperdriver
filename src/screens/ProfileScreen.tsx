import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { db } from '../../firebase_confing/firebase';
import { collection, deleteField, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where } from '@react-native-firebase/firestore';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons, FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';

const ProfileScreen = ({ setUser }: any) => {
  const [driverData, setDriverData] = useState<any>(null);
  const [vehicleData, setVehicleData] = useState<any>(null);
  const [stats, setStats] = useState({ totalRides: 0, completedRides: 0, totalEarnings: 0, rating: 4.8 });
  const [driverEmail, setDriverEmail] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Load user email
  useEffect(() => {
    (async () => {
      const storedUser = await SecureStore.getItemAsync('user');
      if (storedUser) {
        const { email } = JSON.parse(storedUser);
        setDriverEmail(email);
      } else setLoading(false);
    })();
  }, []);

  // Live listener for driver + vehicle + stats
  useEffect(() => {
    if (!driverEmail) return;

    setLoading(true);

    // 👤 Driver profile live updates
    const driverQuery = query(collection(db, 'drivers'), where('email', '==', driverEmail));
    const unsubDriver = onSnapshot(driverQuery, (snapshot) => {
      if (!snapshot.empty) {
        const driver = snapshot.docs.map((d:any) => ({ id: d.id, ...d.data() }))[0];
        setDriverData(driver);
      }
    });

    // 🚗 Vehicle live updates (status, type, etc.)
    const vehicleQuery = query(collection(db, 'uper_drivers'), where('email', '==', driverEmail));
    const unsubVehicle = onSnapshot(vehicleQuery, (snapshot) => {
      if (!snapshot.empty) {
        const vehicle = snapshot.docs.map((d:any) => ({ id: d.id, ...d.data() }))[0];
        setVehicleData(vehicle);
      } else {
        setVehicleData(null);
      }
    });

    // 🧾 Live ride stats
    const ridesQuery = query(collection(db, 'rides'), where('driverEmail', '==', driverEmail));
    const unsubRides = onSnapshot(ridesQuery, (snapshot) => {
      const rides = snapshot.docs.map((d:any) => ({ id: d.id, ...d.data() }));
      const completed = rides.filter((r: any) => r.status === 'completed');
      const totalEarnings = completed.reduce((sum: number, r: any) => sum + (r.fare || 0), 0);
      setStats({ totalRides: rides.length, completedRides: completed.length, totalEarnings, rating: 4.8 });
      setLoading(false);
    });

    return () => {
      unsubDriver();
      unsubVehicle();
      unsubRides();
    };
  }, [driverEmail]);

  // Manual refresh (still works)
  const onRefresh = async () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 800);
  };

  const handleLogout = async () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          try {
            await SecureStore.deleteItemAsync('user');
            const driverRef = doc(db, 'uper_drivers', driverData?.email);
            await updateDoc(driverRef, { status: 'Offline' });
            setUser(null);
          } catch (err) {
            Alert.alert('Error', 'Failed to log out.');
          }
        },
      },
    ]);
  };

  const getInitials = (name: string) => (name ? name.charAt(0).toUpperCase() : 'D');
  const getVehicleIcon = (type: string) => (type?.toLowerCase() === 'bike' ? '🏍️' : type?.toLowerCase() === 'auto' ? '🛺' : '🚗');
  const getStatusText = (status: string) => (status === 'online' ? 'Online • Ready to drive' : 'Offline');

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-black justify-center items-center">
        <ActivityIndicator size="large" color="#60a5fa" />
        <Text className="text-gray-400 mt-4">Loading profile...</Text>
      </SafeAreaView>
    );
  }

  return (
    <View className="flex-1 bg-black">

      {/* Header */}
      <View  className="px-6 py-4 border-b border-gray-800">
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-2xl font-bold text-white">My Profile</Text>
            <Text className="text-gray-400 text-sm mt-1">Driver account</Text>
          </View>
          <TouchableOpacity  onPress={onRefresh} disabled={refreshing} className="w-10 h-10 bg-gray-900 rounded-full items-center justify-center shadow-lg" >
            <Ionicons  name="refresh"  size={20}  color={refreshing ? '#6B7280' : 'white'}/>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView  showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3B82F6" colors={['#3B82F6']} /> } contentContainerStyle={{ paddingBottom: 30 }} >
        {/* Profile Header Card */}
        <View  className="mx-4 mt-6" >
          <View className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-3xl border border-gray-700 shadow-2xl overflow-hidden">
            <View className="p-6">
              <View className="flex-row items-center">
                <View className="relative">
                  <View className="bg-blue-500 w-20 h-20 rounded-full items-center justify-center mr-4">
                    <Text className="text-white text-2xl font-bold">{getInitials(driverData?.firstName || 'Driver')}</Text>
                  </View>
                </View>

                <View className="flex-1">
                  <Text className="text-2xl font-bold text-white mb-1">{driverData?.firstName || 'Driver'} {driverData?.lastName || ''}</Text>
                  <Text className="text-gray-400 text-base mb-3">{driverData?.email || 'N/A'}</Text>
                  <View className="flex-row items-center">
                    <View className={`w-3 h-3 rounded-full mr-2 ${vehicleData?.status === 'online' ? 'bg-green-500' : 'bg-red-500'} ${vehicleData?.status === 'online' ? 'animate-pulse' : ''}`} />
                    <Text className={`font-semibold ${vehicleData?.status === 'online' ? 'text-green-400' : 'text-red-400'}`}>
                      {getStatusText(vehicleData?.status || 'offline')}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Stats Row */}
            <View className="border-t border-gray-700 px-6 py-4">
              <View className="flex-row justify-between">
                <View className="items-center flex-1">
                  <Text className="text-white text-lg font-bold">{stats.totalRides}</Text>
                  <Text className="text-gray-400 text-xs mt-1">Total Rides</Text>
                </View>
                <View className="items-center flex-1 border-l border-r border-gray-700">
                  <Text className="text-white text-lg font-bold">{stats.completedRides}</Text>
                  <Text className="text-gray-400 text-xs mt-1">Completed</Text>
                </View>
                <View className="items-center flex-1">
                  <Text className="text-white text-lg font-bold">₹{stats.totalEarnings}</Text>
                  <Text className="text-gray-400 text-xs mt-1">Earnings</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Personal Information */}
        <View  className="mx-4 mt-6" >
          <Section title="Personal Information" icon={<Ionicons name="person-outline" size={20} color="#60A5FA" />} >
            <InfoRow  label="Email"  value={driverData?.email || 'N/A'}  icon={<MaterialIcons name="email" size={18} color="#60A5FA" />} />
            <InfoRow  label="Phone"  value={driverData?.phone || 'Not provided'}  icon={<Ionicons name="call-outline" size={18} color="#60A5FA" />} />
            <InfoRow  label="Location"  value={vehicleData?.city || 'Not specified'}  icon={<MaterialIcons name="location-on" size={18} color="#60A5FA" />} />
          </Section>
        </View>

        {/* Vehicle Information */}
        <View className="mx-4 mt-6" >
          <Section title="Vehicle Information" icon={<FontAwesome5 name="car" size={18} color="#60A5FA" />}>
            <View className="flex-row items-center p-4 border-b border-gray-700">
              <View className="flex-row items-center flex-1">
                <FontAwesome5 name="car-side" size={16} color="#60A5FA" />
                <Text className="text-gray-400 text-sm ml-3 flex-1">Vehicle Type</Text>
              </View>
              <View className="flex-row items-center">
                <Text className="text-2xl mr-2">{getVehicleIcon(vehicleData?.vehicle?.type || 'car')}</Text>
                <Text className="text-blue-400 font-medium capitalize mt-2">{vehicleData?.vehicle?.type || 'Not specified'}</Text>
              </View>
            </View>
            <InfoRow label="Model"  value={vehicleData?.vehicle?.model || 'Not specified'}  icon={<MaterialIcons name="directions-car" size={18} color="#60A5FA" />} />
            <InfoRow label="Plate Number"  value={vehicleData?.vehicle?.plateNumber || 'Not specified'}  icon={<MaterialCommunityIcons name="license" size={18} color="#60A5FA" />} />
            <InfoRow label="Color"  value={vehicleData?.vehicle?.color || 'Not specified'}  icon={<MaterialIcons name="color-lens" size={18} color="#60A5FA" />} />
          </Section>
        </View>

        {/* Account Actions */}
        <View className="mx-4 mt-6" >
          <Section  title="Account Settings"  icon={<Ionicons name="settings-outline" size={20} color="#60A5FA" />}>
            <ActionRow label="Notifications" icon={<Ionicons name="notifications-outline" size={18} color="#60A5FA" />} onPress={() => Alert.alert('Notifications', 'Notification settings would open here')}/>
            
            <ActionRow label="Privacy & Security" icon={<Ionicons name="shield-checkmark-outline" size={18} color="#60A5FA" />} onPress={() => Alert.alert('Privacy', 'Privacy settings would open here')}/>
            
            <ActionRow label="Help & Support" icon={<Ionicons name="help-circle-outline" size={18} color="#60A5FA" />} onPress={() => Alert.alert('Help', 'Help center would open here')}/>

            <ActionRow  label="About" icon={<Ionicons name="information-circle-outline" size={18} color="#60A5FA" />} onPress={() => Alert.alert('About', 'Uper Driver App v1.0.0')} showBorder={false}/>
          </Section>
        </View>

        {/* Logout Button */}
        <View className="mx-4 mt-8 mb-12">
          <TouchableOpacity onPress={handleLogout} className="bg-gradient-to-r from-red-900/30 to-red-800/20 flex-row items-center justify-center p-4 rounded-2xl border border-red-700/50 shadow-lg active:opacity-80">
            <Ionicons name="log-out-outline" size={20} color="#F87171" />
            <Text className="text-red-400 font-semibold text-center ml-3">Logout</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

// Reusable Components
const Section = ({ title, icon, children }: any) => (
  <View>
    <View className="flex-row items-center mb-4">
      {icon}
      <Text className="text-gray-300 text-lg font-semibold ml-2">{title}</Text>
    </View>
    <View className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-2xl border border-gray-700 shadow-lg overflow-hidden">
      {children}
    </View>
  </View>
);

const InfoRow = ({ label, value, icon }: any) => (
  <View className="flex-row items-center justify-between p-4 border-b border-gray-700 last:border-b-0">
    <View className="flex-row items-center flex-1">
      {icon}
      <Text className="text-gray-400 text-sm ml-3 flex-1">{label}</Text>
    </View>
    <Text className="text-blue-400 font-medium text-sm">{value}</Text>
  </View>
);

const ActionRow = ({ label, icon, onPress, showBorder = true }: any) => (
  <TouchableOpacity onPress={onPress} className={`flex-row items-center justify-between p-4 ${showBorder ? 'border-b border-gray-700' : ''} active:bg-gray-750`}>
    <View className="flex-row items-center flex-1">
      {icon}
      <Text className="text-gray-400 text-sm ml-3">{label}</Text>
    </View>
    <Ionicons name="chevron-forward" size={18} color="#6B7280" />
  </TouchableOpacity>
);

export default ProfileScreen;
