// App.tsx - COMPLETE UPDATED VERSION WITH DEEP LINK NAVIGATION
import "./global.css";

import React, { useEffect, useState, useCallback } from 'react';
import { ActivityIndicator, Text, View, Alert, Linking } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';
import { LogBox } from 'react-native';

import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import HomeScreen from './src/screens/HomeScreen';
import RideAcceptScreen from './src/screens/RideAcceptScreen';
import RideHistoryScreen from './src/screens/RideHistoryScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import { SafeAreaView } from "react-native-safe-area-context";

LogBox.ignoreLogs([
  'Non-serializable values were found in the navigation state',
  'Setting a timer',
  'VirtualizedLists should never be nested',
  'Require cycle',
]);

const Stack: any = createNativeStackNavigator();
const Tab: any = createBottomTabNavigator();
export const navigationRef: any = createNavigationContainerRef();

// Deep linking configuration
const linking = {
  prefixes: ['taxigo://', 'https://taxigo.com', 'geo:'],
  config: { screens: { MainTabs: { screens: { RideAccept: 'rideaccept' }}, Login: 'login', Signup: 'signup'},},
};

// Handle deep links when app is already running
const handleDeepLink = (event: { url: string }) => {
  const { url } = event;
  console.log('🔗 Deep link received in App:', url);

  if (!navigationRef.isReady()) {
    console.log('⏳ Navigation not ready, queuing deep link');
    setTimeout(() => handleDeepLink(event), 500);
    return;
  }

  const urlStr = url.toLowerCase();
  
  if (urlStr.includes('rideaccept') || urlStr.includes('geo:') || urlStr.includes('ll=') || urlStr.includes('q=')) {
    console.log('🔗 Navigating to RideAccept via deep link');
    
    // Get current route to avoid unnecessary navigation
    const currentRoute = navigationRef.getCurrentRoute();
    
    if (currentRoute?.name !== 'RideAccept') {
      navigationRef.navigate('MainTabs', { screen: 'RideAccept', params: { deepLinkUrl: url }});
    }
  }
};

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: Error | null }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('❌ App Crashed:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      this.setState({ hasError: false, error: null })
      return (
        <View className="flex-1 justify-center items-center bg-black px-6">
          <StatusBar style="light" />
          <Ionicons name="warning-outline" size={64} color="#EF4444" />
          <Text className="text-white text-xl font-bold mt-6 text-center">
            Something went wrong
          </Text>
          <Text className="text-gray-400 text-sm mt-2 text-center">
            {this.state.error?.message || 'Unknown error occurred'}
          </Text>
          <Text className="text-blue-400 text-base mt-6 underline" onPress={() => this.setState({ hasError: false, error: null })} >
            Try Again
          </Text>
        </View>
      );
    }

    return this.props.children;
  }
}

function BottomTabs({ setUser, route }: any) {
  // Handle deep link navigation from tab bar
  useEffect(() => {
    if (route.params?.deepLinkUrl) {
      console.log('🔗 BottomTabs received deep link:', route.params.deepLinkUrl);
      // The deep link will be passed down to RideAcceptScreen via its route params
    }
  }, [route.params?.deepLinkUrl]);

  return (
    <SafeAreaView className="flex-1 bg-black">
      <StatusBar style="light" />
      <Tab.Navigator screenOptions={({ route }: any) => ({ headerShown: false, tabBarActiveTintColor: '#3B82F6', tabBarInactiveTintColor: '#6B7280', tabBarStyle: { backgroundColor: '#000000', borderTopWidth: 1, borderTopColor: '#1F2937', height: 60, paddingBottom: 8, paddingTop: 8, },  tabBarLabelStyle: { fontSize: 12, fontWeight: '600', }, lazy: true,
          tabBarIcon: ({ color, size }: any) => {
            let iconName = '';
            if (route.name === 'Home') iconName = 'home-outline';
            else if (route.name === 'RideAccept') iconName = 'car-outline';
            else if (route.name === 'RideHistory') iconName = 'list-outline';
            else if (route.name === 'Profile') iconName = 'person-outline';
            return <Ionicons name={iconName as any} size={size} color={color} />;
          },
        })}
      >
        <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Dashboard' }}/>
        <Tab.Screen name="RideAccept"  component={RideAcceptScreen} options={{ title: 'Active Ride' }} initialParams={route.params}  />
        <Tab.Screen name="RideHistory" component={RideHistoryScreen} options={{ title: 'History' }}/>
        <Tab.Screen name="Profile" options={{ title: 'Profile' }}>
          {(props: any) => <ProfileScreen {...props} setUser={setUser} />}
        </Tab.Screen>
      </Tab.Navigator>
    </SafeAreaView>
  );
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initialUrl, setInitialUrl] = useState<string | null>(null);

  const checkUser = useCallback(async () => {
    try {
      const storedUser = await SecureStore.getItemAsync('user');
      
      if (storedUser) {
        try {
          const parsedUser = JSON.parse(storedUser);
          
          if (parsedUser && parsedUser.email) {
            setUser(parsedUser);
          } else {
            console.warn('⚠️ Invalid user data, clearing storage');
            await SecureStore.deleteItemAsync('user').catch(console.error);
            setUser(null);
          }
        } catch (parseError) {
          console.error('❌ Failed to parse user data:', parseError);
          await SecureStore.deleteItemAsync('user').catch(console.error);
          setUser(null);
          setError('Invalid session data. Please login again.');
        }
      } else {
        setUser(null);
      }
    } catch (error: any) {
      console.error('❌ SecureStore error:', error);
      setUser(null);
      setError('Failed to load session. Please restart the app.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Handle initial URL for deep linking
  useEffect(() => {
    const getInitialUrl = async () => {
      try {
        const url = await Linking.getInitialURL();
        if (url) {
          console.log('🔗 Initial URL:', url);
          setInitialUrl(url);
        }
      } catch (error) {
        console.error('Error getting initial URL:', error);
      }
    };

    getInitialUrl();
  }, []);

  useEffect(() => {
    checkUser();
  }, [checkUser]);

  // Navigate to RideAccept when deep link is received and user is logged in
  useEffect(() => {
    if (user && initialUrl && navigationRef.isReady()) {
      const url = initialUrl.toLowerCase();
      if (url.includes('rideaccept') || url.includes('geo:') || url.includes('ll=') || url.includes('q=')) {
        console.log('🔗 Navigating to RideAccept via deep link');
        navigationRef.navigate('MainTabs', { screen: 'RideAccept', params: { deepLinkUrl: initialUrl }});
      }
    }
  }, [user, initialUrl]);

  if (error) {
    return (
      <View className="flex-1 justify-center items-center bg-black px-6">
        <StatusBar style="light" />
        <Ionicons name="alert-circle-outline" size={64} color="#EF4444" />
        <Text className="text-white text-xl font-bold mt-6 text-center">Session Error</Text>
        <Text className="text-gray-400 text-sm mt-2 text-center">{error}</Text>
        <Text   className="text-blue-400 text-base mt-6 underline" onPress={() => { setError(null);  setLoading(false);  setUser(null); }} >
          Continue to Login
        </Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center bg-black">
        <StatusBar style="light" />
        <Text className="text-white text-3xl font-extrabold mb-8 tracking-widest">TaxiGo Driver</Text>
        <View className="flex-row items-center">
          <ActivityIndicator size="small" color="#3B82F6" />
          <Text className="text-white ml-3 text-sm font-semibold">Loading your dashboard...</Text>
        </View>
      </View>
    );
  }

  return (
    <ErrorBoundary>
      <NavigationContainer ref={navigationRef} linking={linking} onReady={() => { console.log('✅ Navigation ready'); Linking.addEventListener('url', handleDeepLink); }}
        onStateChange={(state) => {
          // Reset initialUrl after first navigation
          if (state && initialUrl) {
            setInitialUrl(null);
          }
        }}
      >
        <StatusBar style="light" />
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          {!user ? (
            <>
              <Stack.Screen name="Login">
                {(props: any) => <LoginScreen {...props} setUser={setUser} />}
              </Stack.Screen>
              <Stack.Screen name="Signup" component={SignupScreen} />
            </>
          ) : (
            <Stack.Screen name="MainTabs">
              {(props: any) => <BottomTabs {...props} setUser={setUser} />}
            </Stack.Screen>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </ErrorBoundary>
  );
}