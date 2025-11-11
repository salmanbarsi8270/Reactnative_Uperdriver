// src/screens/SignupScreen.tsx - FIXED
import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Alert, ScrollView } from "react-native";
import { StatusBar } from 'expo-status-bar';
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { ArrowLeftIcon } from "react-native-heroicons/solid";
import { SafeAreaView } from "react-native-safe-area-context";
import { collection, deleteField, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where } from '@react-native-firebase/firestore';
import { db } from "../../firebase_confing/firebase";
import MailChecker from "mailchecker";

const SignupScreen = () => {
  const navigation = useNavigation<any>();
  const [formData, setFormData] = useState<any>({ 
    firstName: "", 
    lastName: "", 
    email: "", 
    phone: "", 
    password: "", 
    confirmPassword: ""
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const updateFormData = (field: string, value: string) => {
    setFormData((prev: any) => ({ ...prev, [field]: value }));
  };

  const handleSignup = async () => {
    const { firstName, lastName, email, phone, password, confirmPassword } = formData;

    if (!firstName || !lastName || !email || !phone || !password || !confirmPassword) {
      setError("Please fill in all fields.");
      return;
    }

    if (!MailChecker.isValid(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    if (phone.length !== 10) {
      setError("Enter a valid 10-digit phone number.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    try {
      setError("");
      setLoading(true);

      const q = query(collection(db, "drivers"), where("email", "==", email.trim()));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        setError("This email is already registered. Please log in instead.");
        return;
      }

      const driverData = { 
        firstName, 
        lastName, 
        email: email.trim(), 
        phone, 
        password, 
        createdAt: new Date().toISOString(), 
        status: "offline"
      };
      
      await setDoc(doc(db, "drivers", email.trim()), driverData);

      Alert.alert("Success", "Account created successfully!");
      navigation.navigate("Login");
    } catch (error) {
      console.error("Signup error:", error);
      Alert.alert("Error", "An error occurred while signing up.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-black">
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior="padding"  className="flex-1">
        <ScrollView 
          className="flex-1" 
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex-1 px-8 py-8">
            <TouchableOpacity className="mb-6" onPress={() => navigation.goBack()}>
              <ArrowLeftIcon size={25} color="white" />
            </TouchableOpacity>

            <Text className="text-4xl font-bold text-white mb-2">Create Account</Text>
            <Text className="text-lg text-gray-400 mb-8">
              Sign up to start driving
            </Text>

            <View className="flex-row space-x-4">
              <View className="flex-1 bg-gray-900 rounded-2xl px-4 py-4">
                <TextInput 
                  className="text-white text-lg" 
                  placeholder="First name" 
                  placeholderTextColor="#9CA3AF" 
                  value={formData.firstName} 
                  onChangeText={(text) => updateFormData("firstName", text)}
                  editable={!loading}
                  autoCapitalize="words"
                  autoCorrect={false}
                />
              </View>
              <View className="flex-1 bg-gray-900 rounded-2xl px-4 py-4 ml-2">
                <TextInput 
                  className="text-white text-lg" 
                  placeholder="Last name" 
                  placeholderTextColor="#9CA3AF" 
                  value={formData.lastName} 
                  onChangeText={(text) => updateFormData("lastName", text)}
                  editable={!loading}
                  autoCapitalize="words"
                  autoCorrect={false}
                />
              </View>
            </View>

            <View className="bg-gray-900 rounded-2xl px-4 py-4 mt-4">
              <TextInput 
                className="text-white text-lg" 
                placeholder="Email address" 
                placeholderTextColor="#9CA3AF" 
                keyboardType="email-address" 
                autoCapitalize="none" 
                value={formData.email} 
                onChangeText={(text) => updateFormData("email", text)}
                editable={!loading}
                autoCorrect={false}
              />
            </View>

            <View className="bg-gray-900 rounded-2xl px-4 py-4 mt-4">
              <TextInput 
                className="text-white text-lg" 
                placeholder="Phone number" 
                placeholderTextColor="#9CA3AF" 
                keyboardType="phone-pad" 
                maxLength={10} 
                value={formData.phone} 
                onChangeText={(text) => updateFormData("phone", text)}
                editable={!loading}
              />
            </View>

            <View className="bg-gray-900 rounded-2xl px-4 py-4 flex-row items-center mt-4">
              <TextInput 
                className="flex-1 text-white text-lg" 
                placeholder="Password" 
                placeholderTextColor="#9CA3AF" 
                value={formData.password} 
                onChangeText={(text) => updateFormData("password", text)} 
                secureTextEntry={!showPassword}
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

            <View className="bg-gray-900 rounded-2xl px-4 py-4 mt-4">
              <TextInput 
                className="text-white text-lg" 
                placeholder="Confirm password" 
                placeholderTextColor="#9CA3AF" 
                value={formData.confirmPassword} 
                onChangeText={(text) => updateFormData("confirmPassword", text)} 
                secureTextEntry={!showPassword}
                editable={!loading}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {error ? (
              <Text className="text-red-500 text-center mt-4 font-semibold">{error}</Text>
            ) : null}

            <TouchableOpacity 
              className="bg-white rounded-2xl py-5 items-center mt-6" 
              onPress={handleSignup} 
              disabled={loading}
            >
              <Text className="text-black text-xl font-bold">
                {loading ? "Signing Up..." : "Sign Up"}
              </Text>
            </TouchableOpacity>

            <View className="flex-row justify-center mt-4 mb-8">
              <Text className="text-gray-400 text-base">
                Already have an account?{" "}
              </Text>
              <TouchableOpacity 
                onPress={() => { 
                  setError(""); 
                  navigation.navigate("Login"); 
                }}
                disabled={loading}
              >
                <Text className="text-white font-bold text-base">Login</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default SignupScreen;