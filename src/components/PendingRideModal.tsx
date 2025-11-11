// src/components/PendingRideModal.tsx - WITH NOTIFICATIONS & AUTO-REJECT TIMER
import React, { useEffect, useState, useRef } from 'react';
import { View, Text, Modal, TouchableOpacity, ActivityIndicator, Alert, Linking, AppState } from 'react-native';
import { collection, deleteField, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where } from '@react-native-firebase/firestore';
import { db } from '../../firebase_confing/firebase';
import { useDriverEmail } from '../hooks/useDriverEmail';
import { Entypo, Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import axios from "axios"; 
import messaging from "@react-native-firebase/messaging";

type RideStatus = 'pending' | 'accepted' | 'arrived' | 'picked' | 'started' | 'completed' | 'cancelled' | 'rejected';
const SERVER_URL = "https://notification-backend-dgmj.onrender.com/send-notification"; 
// ✅ Configure notification handler
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const PendingRideModal = () => {
  const [visible, setVisible] = useState(false);
  const [rideData, setRideData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [eloading, seteLoading] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(300); // 5 minutes in seconds
  const driverEmail = useDriverEmail();
  const navigation = useNavigation(); 

  const [fcmToken, setFcmToken] = useState<string | null>(null);

  // Track last processed ride to prevent duplicate processing
  const lastProcessedRideId = useRef<string | null>(null);
  const lastProcessedStatus = useRef<RideStatus | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const isProcessingAction = useRef(false);
  const hasShownModal = useRef(false);
  const notificationListener = useRef<any>(null);
  const responseListener = useRef<any>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const autoRejectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const requestFCMToken = async () => {
      const token = await messaging().getToken();
      console.log("🔥 FCM Token:", token);
      setFcmToken(token);
    };
    requestFCMToken()
  }, []);


  // ✅ Request notification permissions on mount
  useEffect(() => {
    requestNotificationPermissions();

    // Handle notification tap
    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      if (data?.rideId && data?.action === 'view_ride') {
        (navigation as any).navigate('RideAccept', { rideId: data.rideId });
      }
    });

    return () => {
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  // ✅ Countdown timer effect
  useEffect(() => {
    if (visible && rideData) {
      // Reset timer to 5 minutes
      setTimeRemaining(300);

      // Start countdown
      timerRef.current = setInterval(() => {
        setTimeRemaining((prev) => {
          if (prev <= 1) {
            // Time's up - auto reject
            clearInterval(timerRef.current!);
            handleAutoReject();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      // Cleanup timer on unmount or when modal closes
      return () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        if (autoRejectTimeoutRef.current) {
          clearTimeout(autoRejectTimeoutRef.current);
          autoRejectTimeoutRef.current = null;
        }
      };
    }
  }, [visible, rideData]);

  const requestNotificationPermissions = async () => {
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        console.warn('⚠️ Notification permissions not granted');
      } else {
        console.log('✅ Notification permissions granted');
      }
    } catch (error) {
      console.error('❌ Error requesting notification permissions:', error);
    }
  };

  // ✅ Send local and background notification for new ride
const sendRideNotification = async (ride: any) => {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") {
      console.warn("⚠️ Cannot send notification - permission not granted");
      return;
    }

    if (!fcmToken) {
      console.warn("⚠️ FCM token not available yet");
      return;
    }

    const payload = {
      token: await messaging().getToken(),
      title: "🚘 New Ride Request!",
      body: `Pickup: ${ride.pickup?.address || "Unknown"} | Fare: ₹${ride.fare || "0"}\n⏰ Respond within 5 minutes`,
      data: { rideId: ride.id, action: "view_ride", fare: String(ride.fare || "0"),},
    };

    console.log("📤 Sending notification request to server:", payload);

    const response = await axios.post(SERVER_URL, payload);

    if (response.data.success) {
      console.log("✅ Notification sent successfully via server:", response.data.response);
    } else {
      console.error("❌ Server error:", response.data);
    }

    // ⚙️ Check app state
    const currentState = AppState.currentState;
    console.log("📱 App state:", currentState);

    // ✅ Only show local notification if app is active (foreground)
    if (currentState === "active") {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "🚘 New Ride Request!",
          body: `Pickup: ${ride.pickup?.address || "Unknown"}\nFare: ₹${ride.fare || "0"}\n⏰ Respond within 5 minutes`,
          sound: true,
          priority: Notifications.AndroidNotificationPriority.HIGH,
          data: { rideId: ride.id, action: "view_ride", ride },
        },
        trigger: null,
      });

      console.log("🔔 Local notification shown (foreground only).");
    } else {
      console.log("🛰 Background/killed: handled by FCM push only.");
    }
  } catch (error) {
    console.error("❌ Error sending notification:", error);
  }
};

  useEffect(() => {
    if (!driverEmail) return;

    const setupListener = async() => {
      try {
        if (unsubscribeRef.current) {
          unsubscribeRef.current();
          unsubscribeRef.current = null;
        }

        const ridesRef = collection(db, 'rides');
        const q = query(ridesRef, where('driverEmail', '==', driverEmail), where('status', '==', 'pending'));

        console.log('🔔 Setting up PendingRideModal listener for:', driverEmail);

        const unsubscribe = onSnapshot(q,(snapshot) => {
            if (isProcessingAction.current) {
              console.log('⏸️ Skipping snapshot - action in progress');
              return;
            }

            if (snapshot.empty) {
              console.log('📭 No pending rides');
              
              
              if (lastProcessedRideId.current !== null) {
                console.log('🔄 Resetting modal state');
                lastProcessedRideId.current = null;
                lastProcessedStatus.current = null;
                hasShownModal.current = false;
                setVisible(false);
                setRideData(null);
                setTimeRemaining(300);

                // Clear timers
                if (timerRef.current) {
                  clearInterval(timerRef.current);
                  timerRef.current = null;
                }
                if (autoRejectTimeoutRef.current) {
                  clearTimeout(autoRejectTimeoutRef.current);
                  autoRejectTimeoutRef.current = null;
                }
              }
              return;
            }

            const docSnap = snapshot.docs[0];
            const data: any = { id: docSnap.id, ...docSnap.data() };

            console.log('📨 Received ride data:', data.id, data.status);

            const isSameRide = lastProcessedRideId.current === data.id;
            const isSameStatus = lastProcessedStatus.current === data.status;

            if (isSameRide && isSameStatus && hasShownModal.current) {
              console.log('⏭️ Same ride already shown - skipping');
              return;
            }

            if (data.status === 'pending') {
              console.log('✅ Showing modal for new pending ride');
              
              if (!isSameRide) {
                sendRideNotification(data);
              }

              lastProcessedRideId.current = data.id;
              lastProcessedStatus.current = data.status;
              hasShownModal.current = true;

              setRideData(data);
              setVisible(true);
            } else {
              console.log('⚠️ Ride status is not pending:', data.status);
            }
          },
          (error) => {
            console.error('❌ Snapshot error:', error);
          }
        );

        unsubscribeRef.current = unsubscribe;
      } catch (error) {
        console.error('❌ Error setting up listener:', error);
      }
    };

    setupListener();

    return () => {
      console.log('🧹 Cleaning up PendingRideModal listener');
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (autoRejectTimeoutRef.current) {
        clearTimeout(autoRejectTimeoutRef.current);
        autoRejectTimeoutRef.current = null;
      }
    };
  }, [driverEmail]);

  const handleAutoReject = async () => {
    if (!rideData?.id || isProcessingAction.current) {
      console.log('⏸️ Already processing or no ride data');
      return;
    }

    try {
      isProcessingAction.current = true;
      const rideRef = doc(db, 'rides', rideData.id);
      
      console.log('⏰ Auto-rejecting ride due to timeout:', rideData.id);

      await updateDoc(rideRef, {
        status: 'rejected',
        cancelledBy: 'driver',
        cancelReason: 'timeout',
        cancelledAt: new Date(),
      });

      try {
        const driverRef = doc(db, 'uper_drivers', driverEmail);
        await updateDoc(driverRef, { status: 'online', timestamp: new Date() });
      } catch (e) {
        console.warn('⚠️ Could not update driver status:', e);
      }

      // Send notification
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '⏰ Ride Request Expired',
          body: 'You did not respond within 5 minutes. The ride has been automatically rejected.',
          sound: true,
        },
        trigger: null,
      });

      await new Promise(resolve => setTimeout(resolve, 500));

      lastProcessedRideId.current = null;
      lastProcessedStatus.current = null;
      hasShownModal.current = false;

      setVisible(false);
      setRideData(null);

      Alert.alert('Timeout', 'Ride request expired. You did not respond within 5 minutes.');
    } catch (error) {
      console.error('❌ Error auto-rejecting ride:', error);
    } finally {
      isProcessingAction.current = false;
    }
  };

const handleAccept = async () => {
  if (!rideData?.id || isProcessingAction.current) {
    console.log('⏸️ Already processing or no ride data');
    return;
  }

  try {
    isProcessingAction.current = true;
    setLoading(true);

    // Clear any timers
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoRejectTimeoutRef.current) {
      clearTimeout(autoRejectTimeoutRef.current);
      autoRejectTimeoutRef.current = null;
    }

    const rideRef = doc(db, "rides", rideData.id);
    const rideSnap = await getDoc(rideRef);
    const rideInfo: any = rideSnap.data();
    const customerFcmToken = rideInfo.customerFcmToken;

    if (!rideSnap.exists()) {
      Alert.alert("Error", "Ride not found.");
      return;
    }

    // Update ride status in Firestore
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    console.log('✅ Accepting ride:', rideData.id);

    await updateDoc(rideRef, { status: 'accepted', otp: otpCode, acceptedAt: new Date(),});

    // Update driver status
    try {
      const driverRef = doc(db, 'uper_drivers', driverEmail);
      await updateDoc(driverRef, { status: 'busy', currentRideId: rideData.id, timestamp: new Date(),});
    } catch (e) {
      console.warn('⚠️ Could not update driver status:', e);
    }

    // Send FCM notification to customer (if available)
    if (customerFcmToken) {
      const payload = {
        token: customerFcmToken,
        title: "🚘 Your Ride Has Been Accepted!",
        body: `Driver ${rideData.driverName || "Your driver"} is on the way.`,
        data: { rideId: rideData.id, action: "ride_accepted" },
      };

      try {
        await axios.post(SERVER_URL, payload);
        console.log('📩 Notification sent to customer.');
      } catch (notifError) {
        console.error('⚠️ Failed to send customer notification:', notifError);
      }
    }

    // Local device notification
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '✅ Ride Accepted',
        body: 'Navigate to pickup location now!',
        sound: true,
      },
      trigger: null,
    });

    // Reset local state
    lastProcessedRideId.current = null;
    lastProcessedStatus.current = null;
    hasShownModal.current = false;
    setVisible(false);
    setRideData(null);

    Alert.alert('Success', 'Ride accepted! Navigate to pickup location.', [
      { text: 'View Ride', onPress: () => (navigation as any).navigate('RideAccept') },
    ]);

  } catch (error) {
    console.error('❌ Error accepting ride:', error);
    Alert.alert('Error', 'Failed to accept ride. Please try again.');
  } finally {
    setLoading(false);
    setTimeout(() => {
      isProcessingAction.current = false;
    }, 1000);
  }
};


  const handleReject = async () => {
    if (!rideData?.id || isProcessingAction.current) {
      console.log('⏸️ Already processing or no ride data');
      return;
    }

    Alert.alert('Reject Ride', 'Are you sure you want to reject this ride request?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reject',
        style: 'destructive',
        onPress: async () => {
          try {
            // Clear timers
            if (timerRef.current) {
              clearInterval(timerRef.current);
              timerRef.current = null;
            }
            if (autoRejectTimeoutRef.current) {
              clearTimeout(autoRejectTimeoutRef.current);
              autoRejectTimeoutRef.current = null;
            }

            isProcessingAction.current = true;
            seteLoading(true);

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
            console.log('❌ Rejecting ride:', rideData.id);
            await updateDoc(rideRef, {
              status: 'rejected',
              cancelledAt: new Date(),
            });

            try {
              const driverRef = doc(db, 'uper_drivers', driverEmail);
              await updateDoc(driverRef, { status: 'online', timestamp: new Date() });
            } catch (e) {
              console.warn('⚠️ Could not update driver status:', e);
            }

            await new Promise(resolve => setTimeout(resolve, 500));

            lastProcessedRideId.current = null;
            lastProcessedStatus.current = null;
            hasShownModal.current = false;

            setVisible(false);
            setRideData(null);

            Alert.alert('Ride Rejected', 'You have rejected the ride request.');
          } catch (error) {
            console.error('❌ Error rejecting ride:', error);
            Alert.alert('Error', 'Failed to reject ride.');
          } finally {
            seteLoading(false);
            setTimeout(() => {
              isProcessingAction.current = false;
            }, 1000);
          }
        },
      },
    ]);
  };

  const openMaps = () => {
    if (!rideData?.pickup) return;

    const { latitude, longitude } = rideData.pickup;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
    
    Linking.openURL(url).catch((err) => {
      console.error('Error opening maps:', err);
      Alert.alert('Error', 'Could not open maps');
    });
  };

  // Format time as MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Get timer color based on remaining time
  const getTimerColor = () => {
    if (timeRemaining > 180) return 'text-green-400'; // > 3 mins
    if (timeRemaining > 60) return 'text-yellow-400'; // > 1 min
    return 'text-red-400'; // < 1 min
  };

  const getTimerBgColor = () => {
    if (timeRemaining > 180) return 'bg-green-500/20 border-green-500';
    if (timeRemaining > 60) return 'bg-yellow-500/20 border-yellow-500';
    return 'bg-red-500/20 border-red-500';
  };

  if (!visible || !rideData) return null;

  return (
    <Modal visible={visible}
      animationType="slide"
      transparent
      onRequestClose={() => {
        Alert.alert('Close Modal', 'Do you want to reject this ride?', [
          { text: 'Stay', style: 'cancel' },
          { text: 'Reject Ride', style: 'destructive', onPress: handleReject },
        ]);
      }}
    >
      <View className="flex-1 bg-black/70 justify-end">
        <View className="bg-gray-900 rounded-t-3xl p-6 border-t-2 border-blue-500">
          <TouchableOpacity className="items-center mb-2">
            <Entypo name="chevron-thin-down" size={24} color="gray" />
          </TouchableOpacity>

          {/* Timer Display */}
          <View className={`${getTimerBgColor()} border rounded-2xl p-4 mb-4 items-center`}>
            <View className="flex-row items-center">
              <Ionicons name="timer-outline" size={24} color={timeRemaining > 60 ? '#10B981' : '#EF4444'} />
              <Text className={`${getTimerColor()} font-bold text-3xl ml-3`}>
                {formatTime(timeRemaining)}
              </Text>
            </View>
            <Text className="text-gray-400 text-xs mt-2">
              {timeRemaining > 60 ? 'Time remaining to respond' : '⚠️ RESPOND QUICKLY!'}
            </Text>
          </View>

          {/* Header */}
          <View className="flex-row items-center justify-between mb-6">
            <View className="flex-row items-center">
              <View className="bg-blue-500 p-3 rounded-full mr-3">
                <Ionicons name="car-sport" size={24} color="white" />
              </View>
              <View>
                <Text className="text-white font-bold text-xl">New Ride Request</Text>
                <Text className="text-gray-400 text-sm">Respond quickly to accept</Text>
              </View>
            </View>
            <View className="bg-blue-500/20 px-3 py-1 rounded-full">
              <Text className="text-blue-400 font-semibold text-xs">PENDING</Text>
            </View>
          </View>

          {/* Ride Details */}
          <View className="bg-gray-800 rounded-2xl p-4 mb-4">
            <View className="flex-row items-start mb-4">
              <View className="bg-green-500 rounded-full w-8 h-8 items-center justify-center mr-3">
                <Ionicons name="location" size={18} color="white" />
              </View>
              <View className="flex-1">
                <Text className="text-gray-400 text-xs font-semibold mb-1">PICKUP</Text>
                <Text className="text-white text-sm" numberOfLines={2}>
                  {rideData.pickup?.address || 'Location not specified'}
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
                  {rideData.dropoff?.address || 'Location not specified'}
                </Text>
              </View>
            </View>
          </View>

          {/* Stats */}
          <View className="flex-row justify-between mb-6 bg-gray-800 rounded-2xl p-4">
            <View className="items-center flex-1">
              <Text className="text-gray-400 text-xs mb-1">FARE</Text>
              <Text className="text-green-400 font-bold text-lg">₹{rideData.fare || '0'}</Text>
            </View>
            <View className="w-px bg-gray-700" />
            <View className="items-center flex-1">
              <Text className="text-gray-400 text-xs mb-1">DISTANCE</Text>
              <Text className="text-white font-bold text-lg">
                {rideData.distance ? rideData.distance.toFixed(1) : '0.0'} km
              </Text>
            </View>
            <View className="w-px bg-gray-700" />
            <View className="items-center flex-1">
              <Text className="text-gray-400 text-xs mb-1">DURATION</Text>
              <Text className="text-white font-bold text-lg">{rideData.duration || '0'} min</Text>
            </View>
          </View>

          {/* Map Button */}
          <TouchableOpacity
            onPress={openMaps}
            className="bg-blue-500/20 border border-blue-500 rounded-2xl py-3 mb-4 flex-row items-center justify-center"
            disabled={loading}
          >
            <MaterialIcons name="directions" size={20} color="#3B82F6" />
            <Text className="text-blue-400 font-semibold ml-2">Open in Maps</Text>
          </TouchableOpacity>

          {/* Action Buttons */}
          <View className="flex-row space-x-3">
            <TouchableOpacity
              onPress={handleReject}
              disabled={loading || eloading}
              className="flex-1 bg-red-500 rounded-2xl py-4 items-center"
              style={{
                shadowColor: '#EF4444',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 8,
                elevation: 4,
              }}
            >
              {eloading ? (
                <ActivityIndicator color="white" />
              ) : (
                <>
                  <Ionicons name="close-circle" size={24} color="white" />
                  <Text className="text-white font-bold text-base mt-1">Reject</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleAccept}
              disabled={loading || eloading}
              className="flex-1 bg-green-500 rounded-2xl py-4 items-center"
              style={{
                shadowColor: '#10B981',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 8,
                elevation: 4,
              }}
            >
              {loading ? (
                <ActivityIndicator color="white" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={24} color="white" />
                  <Text className="text-white font-bold text-base mt-1">Accept</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Info Text */}
          <Text className="text-gray-500 text-xs text-center mt-4">
            Auto-rejects after 5 minutes • Accepting navigates to ride details
          </Text>
        </View>
      </View>
    </Modal>
  );
};

export default PendingRideModal;