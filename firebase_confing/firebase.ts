import firebase from '@react-native-firebase/app';
import firestore from '@react-native-firebase/firestore';

const db = firestore();
db.settings({persistence: true,});
db.settings({ignoreUndefinedProperties: true,});

export { firebase, db };
