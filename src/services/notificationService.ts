// src/services/notificationService.ts
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export class NotificationService {
  private static instance: NotificationService;

  public static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  async initialize() {
    try {
      // Configure notification handler
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });

      // Request permissions
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        console.warn('⚠️ Notification permissions not granted');
        return false;
      }

      // Get push token (for remote notifications if needed)
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'default',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#FF231F7C',
        });
      }

      console.log('✅ Notification service initialized');
      return true;
    } catch (error) {
      console.error('❌ Error initializing notification service:', error);
      return false;
    }
  }

  async sendRideNotification(ride: any) {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') {
        console.warn('⚠️ Cannot send notification - permission not granted');
        return;
      }

      await Notifications.scheduleNotificationAsync({
        content: {
          title: '🚘 New Ride Request!',
          body: `Pickup: ${ride.pickup?.address || 'Unknown'}\nFare: ₹${ride.fare || '0'}\n⏰ Respond within 5 minutes`,
          sound: true,
          priority: Notifications.AndroidNotificationPriority.HIGH,
          data: { 
            rideId: ride.id, 
            action: 'view_ride', 
            ride: JSON.stringify(ride) // Stringify to avoid issues
          },
        },
        trigger: null,
      });

      console.log('✅ Notification sent for ride:', ride.id);
    } catch (error) {
      console.error('❌ Error sending notification:', error);
    }
  }

  async sendAutoRejectNotification() {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '⏰ Ride Request Expired',
          body: 'You did not respond within 5 minutes. The ride has been automatically rejected.',
          sound: true,
        },
        trigger: null,
      });
    } catch (error) {
      console.error('❌ Error sending auto-reject notification:', error);
    }
  }

  async sendRideAcceptedNotification() {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '✅ Ride Accepted',
          body: 'Navigate to pickup location now!',
          sound: true,
        },
        trigger: null,
      });
    } catch (error) {
      console.error('❌ Error sending ride accepted notification:', error);
    }
  }
}

export const notificationService = NotificationService.getInstance();