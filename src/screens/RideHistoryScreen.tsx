// RideHistoryScreen.tsx - OPTIMIZED VERSION
import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, Animated } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { collection, deleteField, doc, getDoc, getDocs, onSnapshot, orderBy, query, setDoc, updateDoc, where } from '@react-native-firebase/firestore';
import { db } from '../../firebase_confing/firebase';
import { useDriverEmail } from '../hooks/useDriverEmail';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

const RideHistoryScreen = () => {
  const navigation = useNavigation<any>();
  const [rides, setRides] = useState<any[]>([]);
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fadeAnim = useState(new Animated.Value(0))[0];
  const slideAnim = useState(new Animated.Value(50))[0];

  const currentDriver = useDriverEmail();

  const fetchRides = useCallback(async () => {
    if (!currentDriver) {
      console.log('No driver email available');
      setError('Driver not authenticated');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let q;
      try {
        q = query(
          collection(db, 'rides'), 
          where('driverEmail', '==', currentDriver), 
          orderBy('createdAt', 'desc')
        );
      } catch {
        q = query(
          collection(db, 'rides'), 
          where('driverEmail', '==', currentDriver)
        );
      }

      const snapshot = await getDocs(q);
      const rideData: any = snapshot.docs.map((doc:any) => ({
        id: doc.id,
        ...doc.data(),
      }));

      rideData.sort((a: any, b: any) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return timeB - timeA;
      });

      setRides(rideData);

      Animated.parallel([
        Animated.timing(fadeAnim, { 
          toValue: 1, 
          duration: 600, 
          useNativeDriver: true,
        }), 
        Animated.timing(slideAnim, { 
          toValue: 0, 
          duration: 600, 
          useNativeDriver: true,
        }),
      ]).start();
    } catch (error) {
      console.error('Error fetching rides:', error);
      setError('Failed to load rides. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [currentDriver, fadeAnim, slideAnim]);

  useEffect(() => {
    fetchRides();
  }, [fetchRides]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fadeAnim.setValue(0);
    slideAnim.setValue(50);
    fetchRides();
  }, [fetchRides, fadeAnim, slideAnim]);

  const filteredRides = useMemo(() => {
    return rides.filter((ride) => 
      selectedFilter === 'all' ? true : ride.status === selectedFilter
    );
  }, [rides, selectedFilter]);

  const getStatusConfig = (status: string) => {
    const map: any = {
      completed: { bg: '#22c55e', text: 'Completed', icon: 'checkmark-circle' },
      cancelled: { bg: '#ef4444', text: 'Cancelled', icon: 'close-circle' },
      pending: { bg: '#eab308', text: 'Pending', icon: 'time' },
      rejected: { bg: '#f97316', text: 'Rejected', icon: 'close-circle' },
      started: { bg: '#3b82f6', text: 'In Progress', icon: 'play-circle' },
      arrived: { bg: '#a855f7', text: 'Arrived', icon: 'location' },
      accepted: { bg: '#38bdf8', text: 'Accepted', icon: 'car' },
      picked: { bg: '#10b981', text: 'Picked Up', icon: 'navigate' },
    };
    return map[status] || { bg: '#6b7280', text: status, icon: 'help-circle' };
  };

  const stats = useMemo(() => {
    const totalEarnings = rides
      .filter((r) => r.status === 'completed')
      .reduce((sum, r) => sum + (r.fare || 0), 0);
    
    const totalRides = rides.filter((r) => r.status === 'completed').length;
    const cancelledRides = rides.filter((r) => r.status === 'cancelled').length;
    const rejectedRides = rides.filter((r) => r.status === 'rejected').length;

    return { totalEarnings, totalRides, cancelledRides, rejectedRides };
  }, [rides]);

  const formatDate = (timestamp: any) => {
    try {
      const date = timestamp?.toDate ? timestamp.toDate() : new Date(timestamp);
      return date.toLocaleDateString('en-IN', { 
        day: '2-digit', 
        month: 'short', 
        year: 'numeric',
      });
    } catch {
      return 'N/A';
    }
  };

  const formatTime = (timestamp: any) => {
    try {
      const date = timestamp?.toDate ? timestamp.toDate() : new Date(timestamp);
      return date.toLocaleTimeString('en-IN', { 
        hour: '2-digit', 
        minute: '2-digit' 
      });
    } catch {
      return '';
    }
  };

  const FilterButton = ({ filter, label, icon }: any) => (
    <TouchableOpacity 
      className={`flex-row items-center px-4 py-3 mr-3 rounded-2xl ${
        selectedFilter === filter ? 'bg-white' : 'bg-gray-900'
      }`} 
      onPress={() => setSelectedFilter(filter)} 
    >
      <Ionicons 
        name={icon} 
        size={16} 
        color={selectedFilter === filter ? '#000' : '#fff'}
      />
      <Text 
        className={`ml-2 font-semibold ${
          selectedFilter === filter ? 'text-black' : 'text-white'
        }`} 
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  const RideCard = ({ ride }: any) => {
    const cfg = getStatusConfig(ride.status);
    
    return (
      <Animated.View 
        key={`ride-${ride.id}`}
        style={{ 
          opacity: fadeAnim, 
          transform: [{ translateY: slideAnim }],
        }} 
      >
        <View className="bg-gray-900 rounded-3xl p-5 mb-4">
          <View className="flex-row justify-between items-center mb-4">
            <View className="flex-row items-center">
              <View 
                style={{ backgroundColor: cfg.bg }} 
                className="w-3 h-3 rounded-full mr-3" 
              />
              <Text className="text-white font-bold text-2xl">
                ₹{ride.fare?.toFixed(0) || '0'}
              </Text>
            </View>
            <View className="items-end">
              <View className="flex-row items-center bg-gray-800 px-3 py-1 rounded-full">
                <Ionicons name={cfg.icon} size={14} color={cfg.bg} />
                <Text className="text-xs font-bold ml-1" style={{ color: cfg.bg }}>
                  {cfg.text}
                </Text>
              </View>
              <Text className="text-gray-400 text-xs mt-1">
                {formatDate(ride.createdAt)} • {formatTime(ride.createdAt)}
              </Text>
            </View>
          </View>

          <View className="space-y-3 mb-4">
            <View key={`${ride.id}-pickup`} className="flex-row items-start">
              <View className="w-2 h-2 bg-green-400 rounded-full mt-2 mr-3" />
              <View className="flex-1">
                <Text className="text-gray-400 text-xs font-semibold mb-1">
                  PICKUP
                </Text>
                <Text className="text-white text-sm leading-5">
                  {ride.pickup?.address || 'Pickup not specified'}
                </Text>
              </View>
            </View>

            <View key={`${ride.id}-dropoff`} className="flex-row items-start">
              <View className="w-2 h-2 bg-red-400 rounded-full mt-2 mr-3" />
              <View className="flex-1">
                <Text className="text-gray-400 text-xs font-semibold mb-1">
                  DROPOFF
                </Text>
                <Text className="text-white text-sm leading-5">
                  {ride.dropoff?.address || 'Dropoff not specified'}
                </Text>
              </View>
            </View>
          </View>

          <View className="border-t border-gray-800 pt-3">
            <View className="flex-row justify-between items-center">
              <View className="flex-row items-center">
                <FontAwesome5 name="route" size={12} color="#9CA3AF" />
                <Text className="text-gray-400 text-xs ml-2">
                  {ride.distance?.toFixed(1) || '0'} km • {ride.duration || '0'} min
                </Text>
              </View>

              <View className="flex-row items-center">
                <MaterialIcons name="directions-car" size={12} color="#9CA3AF" />
                <Text className="text-gray-400 text-xs ml-1">
                  {ride.vehicleType || 'N/A'}
                </Text>
              </View>
            </View>

            {(ride.vehicleModel || ride.vehicleNumber || ride.vehicleColor) && (
              <View className="mt-2">
                <Text className="text-gray-500 text-xs">
                  {[ride.vehicleModel, ride.vehicleNumber, ride.vehicleColor]
                    .filter(Boolean)
                    .join(' • ')}
                </Text>
              </View>
            )}
          </View>
        </View>
      </Animated.View>
    );
  };

  return (
    <View className="flex-1 bg-black">

      <View className="px-6 pt-6 pb-4 bg-black">
        <View className="flex-row items-center justify-between mb-6">
          <View className="flex-row items-center">
            <TouchableOpacity 
              onPress={() => navigation.canGoBack() && navigation.goBack()} 
              className="mr-4 p-2 bg-gray-900 rounded-full" 
            >
              <Ionicons name="arrow-back" size={20} color="white" />
            </TouchableOpacity>
            <View>
              <Text className="text-2xl font-bold text-white">Ride History</Text>
              <Text className="text-gray-400 text-sm">
                {rides.length} total • {stats.totalRides} completed
              </Text>
            </View>
          </View>

          <TouchableOpacity 
            onPress={onRefresh} 
            disabled={refreshing} 
            className={`p-2 bg-gray-900 rounded-full ${
              refreshing ? 'opacity-50' : ''
            }`} 
          >
            <Ionicons 
              name="refresh" 
              size={20} 
              color={refreshing ? '#888' : 'white'} 
            />
          </TouchableOpacity>
        </View>

        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          className="mb-6" 
          contentContainerStyle={{ paddingRight: 20 }}
        >
          <LinearGradient 
            colors={['#22c55e', '#16a34a']} 
            className="rounded-2xl p-4 mr-4 min-w-[140px]"
          >
            <View className="flex-row items-center mb-2">
              <Ionicons name="wallet" size={16} color="white" />
              <Text className="text-white text-sm font-semibold ml-2">Earnings</Text>
            </View>
            <Text className="text-white text-xl font-bold">
              ₹{stats.totalEarnings.toFixed(0)}
            </Text>
            <Text className="text-green-100 text-xs mt-1">{stats.totalRides} rides</Text>
          </LinearGradient>

          <LinearGradient 
            colors={['#3b82f6', '#06b6d4']} 
            className="rounded-2xl p-4 mr-4 min-w-[140px]"
          >
            <View className="flex-row items-center mb-2">
              <Ionicons name="checkmark-done" size={16} color="white" />
              <Text className="text-white text-sm font-semibold ml-2">Completed</Text>
            </View>
            <Text className="text-white text-xl font-bold">{stats.totalRides}</Text>
            <Text className="text-blue-100 text-xs mt-1">Successful rides</Text>
          </LinearGradient>

          <LinearGradient 
            colors={['#f59e0b', '#f97316']} 
            className="rounded-2xl p-4 mr-4 min-w-[140px]"
          >
            <View className="flex-row items-center mb-2">
              <Ionicons name="warning" size={16} color="white" />
              <Text className="text-white text-sm font-semibold ml-2">Cancelled</Text>
            </View>
            <Text className="text-white text-xl font-bold">{stats.cancelledRides}</Text>
            <Text className="text-orange-100 text-xs mt-1">Not completed</Text>
          </LinearGradient>

          <LinearGradient 
            colors={['#6366f1', '#8b5cf6']} 
            className="rounded-2xl p-4 min-w-[140px]"
          >
            <View className="flex-row items-center mb-2">
              <Ionicons name="close" size={16} color="white" />
              <Text className="text-white text-sm font-semibold ml-2">Rejected</Text>
            </View>
            <Text className="text-white text-xl font-bold">{stats.rejectedRides}</Text>
            <Text className="text-indigo-100 text-xs mt-1">Ride declined</Text>
          </LinearGradient>
        </ScrollView>

        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          className="mb-4"
        >
          <View className="flex-row">
            <FilterButton filter="all" label="All" icon="grid" />
            <FilterButton filter="completed" label="Completed" icon="checkmark-circle" />
            <FilterButton filter="picked" label="In Progress" icon="play-circle" />
            <FilterButton filter="cancelled" label="Cancelled" icon="close-circle" />
            <FilterButton filter="pending" label="Pending" icon="time" />
            <FilterButton filter="rejected" label="Rejected" icon="ban" />
          </View>
        </ScrollView>
      </View>

      {loading && !refreshing ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#10B981" />
          <Text className="text-gray-400 mt-4 text-lg">Loading your rides...</Text>
        </View>
      ) : error ? (
        <View className="flex-1 items-center justify-center px-6">
          <Ionicons name="alert-circle-outline" size={64} color="#EF4444" />
          <Text className="text-gray-400 text-lg mt-4 text-center font-semibold">
            {error}
          </Text>
          <TouchableOpacity 
            className="bg-green-500 px-6 py-3 rounded-full flex-row items-center mt-4" 
            onPress={fetchRides}
          >
            <Ionicons name="refresh" size={18} color="white" />
            <Text className="text-white font-semibold ml-2">Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : !currentDriver ? (
        <View className="flex-1 items-center justify-center px-6">
          <Ionicons name="person-circle-outline" size={64} color="#666" />
          <Text className="text-gray-400 text-lg mt-4 text-center font-semibold">
            Driver not authenticated
          </Text>
        </View>
      ) : (
        <Animated.ScrollView 
          className="flex-1 px-6" 
          showsVerticalScrollIndicator={false} 
          refreshControl={
            <RefreshControl 
              refreshing={refreshing} 
              onRefresh={onRefresh} 
              tintColor="#10B981" 
              colors={['#10B981']}
            />
          } 
          contentContainerStyle={{ paddingBottom: 30 }} 
        >
          {filteredRides.length === 0 ? (
            <View className="items-center justify-center py-20">
              <Ionicons name="car-sport-outline" size={80} color="#374151" />
              <Text className="text-gray-400 text-xl mt-6 font-semibold">
                No rides found
              </Text>
              <Text className="text-gray-500 text-sm mt-3 text-center px-8">
                {selectedFilter === 'all' 
                  ? "You haven't completed any rides yet." 
                  : `No ${selectedFilter} rides yet.`}
              </Text>
              {selectedFilter !== 'all' && (
                <TouchableOpacity 
                  className="mt-6 bg-gray-800 px-6 py-3 rounded-full" 
                  onPress={() => setSelectedFilter('all')}
                >
                  <Text className="text-white font-semibold">Show All Rides</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            filteredRides.map((ride) => <RideCard key={ride.id} ride={ride} />)
          )}
        </Animated.ScrollView>
      )}
    </View>
  );
};

export default RideHistoryScreen;