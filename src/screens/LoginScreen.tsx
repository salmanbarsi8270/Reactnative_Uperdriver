// src/screens/LoginScreen.tsx - FIXED
import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Alert, ActivityIndicator, ScrollView } from "react-native";
import { StatusBar } from 'expo-status-bar';
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as SecureStore from "expo-secure-store";
import { collection, deleteField, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where } from '@react-native-firebase/firestore';
import { db } from "../../firebase_confing/firebase";
import MailChecker from "mailchecker";
import messaging from "@react-native-firebase/messaging";

const LoginScreen = ({ setUser }: any) => {
  const navigation = useNavigation<any>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");

  const handleLogin = async () => {
    if (!email || !password) {
      setError("Please fill in all fields");
      return;
    }

    if (!MailChecker.isValid(email.trim())) {
      setError("Invalid email address.");
      return;
    }

    try {
      setError("");
      setLoading(true);

      const q = query(collection(db, "drivers"), where("email", "==", email.trim()));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        setError("No account found with this email.");
        return;
      }

      const userDoc = querySnapshot.docs[0];
      const userData = userDoc.data();

      if (userData.password !== password) {
        setError("Incorrect password.");
        return;
      }

      await SecureStore.setItemAsync("user", JSON.stringify({ 
        email: userData.email, 
        name: userData.firstName || userData.name 
      }));
      
      setUser({ 
        email: userData.email, 
        name: userData.firstName || userData.name 
      });

      // ✅ Generate & store unique FCM token
    try {
      const fcmToken = await messaging().getToken();
      console.log("🔥 Driver FCM Token:", fcmToken);

      const driverRef = doc(db, "uper_drivers", userData.email);
      await updateDoc(driverRef, { driverFcmToken: fcmToken, updatedAt: new Date() });

      // Optional: handle token refresh (keeps it always updated)
      messaging().onTokenRefresh(async (newToken) => {
        console.log("♻️ Token refreshed:", newToken);
        await updateDoc(driverRef, { driverFcmToken: newToken, updatedAt: new Date() });
      });
    } catch (tokenError) {
      console.error("⚠️ Error generating FCM token:", tokenError);
    }

      Alert.alert("Login Successful", `Welcome back, ${userData.firstName || userData.name}!`);
    } catch (error) {
      console.error("Login error:", error);
      Alert.alert("Error", "An error occurred during login.");
    } finally {
      setLoading(false);
    }
  };

  const clearForm = () => {
    setEmail("");
    setPassword("");
    setError("");
  };

  return (
    <SafeAreaView className="flex-1 bg-black">
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior="padding"  className="flex-1">
        <ScrollView className="flex-1" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", }}>
        <View className="flex-1 justify-center px-8">
          <Text className="text-4xl font-bold text-white mb-2">
            Welcome Back
          </Text>
          <Text className="text-lg text-gray-400 mb-12">
            Sign in to continue your ride
          </Text>

          <View className="items-center mb-16">
            <View className="bg-white rounded-full w-20 h-20 items-center justify-center">
              <Text className="text-2xl font-black text-black">UBER</Text>
            </View>
          </View>

          <View className="space-y-6">
            <View className="bg-gray-900 rounded-2xl px-4 py-2 flex-row items-center mb-3">
              <Text className="text-gray-400 text-lg mr-3">📧</Text>
              <TextInput 
                placeholder="Email address" 
                placeholderTextColor="#9CA3AF" 
                value={email} 
                onChangeText={(text) => { 
                  setEmail(text); 
                  setError("");
                }} 
                className="flex-1 text-white text-lg" 
                keyboardType="email-address" 
                autoCapitalize="none" 
                editable={!loading}
                autoCorrect={false}
              />
            </View>

            <View className="bg-gray-900 rounded-2xl px-4 py-2 flex-row items-center">
              <Text className="text-gray-400 text-lg mr-3">🔒</Text>
              <TextInput 
                placeholderTextColor="#9CA3AF" 
                value={password} 
                onChangeText={(text) => { 
                  setPassword(text); 
                  setError("");
                }} 
                secureTextEntry={!showPassword} 
                placeholder="Password" 
                className="flex-1 text-white text-lg" 
                editable={!loading}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                <Ionicons 
                  name={showPassword ? "eye-off-outline" : "eye-outline"} 
                  size={22} 
                  color="#9CA3AF" 
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity className="items-end mt-1">
              <Text className="text-gray-400 text-base">Forgot Password?</Text>
            </TouchableOpacity>

            {error ? (
              <View className="bg-red-500/10 border border-red-500 rounded-2xl p-3">
                <Text className="text-red-500 text-center font-semibold">{error}</Text>
              </View>
            ) : null}

            <TouchableOpacity 
              className={`rounded-2xl py-3 items-center mt-4 ${loading ? "bg-gray-400" : "bg-white"}`} 
              onPress={handleLogin} 
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#000" />
              ) : (
                <Text className="text-black text-xl font-bold">Login</Text>
              )}
            </TouchableOpacity>

            <View className="flex-row items-center my-6">
              <View className="flex-1 h-px bg-gray-700" />
              <Text className="text-gray-500 mx-4 text-base">or</Text>
              <View className="flex-1 h-px bg-gray-700" />
            </View>

            <View className="flex-row justify-center mt-8">
              <Text className="text-gray-400 text-base">Don't have an account?{" "}</Text>
              <TouchableOpacity 
                onPress={() => { 
                  navigation.navigate("Signup"); 
                  clearForm(); 
                }} 
                disabled={loading}
              >
                <Text className="text-white font-bold text-base">Sign Up</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default LoginScreen;