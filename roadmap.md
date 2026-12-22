# Roadmap

- [x] Move the web app onto TanStack Start
- [x] Phone app (iPhone and Android): Fixtures, fixture detail with availability reply, Squad and Me screens
- [x] Phone app signs in with existing Origin Sports accounts and shows real teams, fixtures, results, squads and availability
- [x] Phone app fixture reminders (scheduled on the phone), notification sign-up for the phone, and opening the fixture a notification is about
- [x] Delete account from inside the phone app
- [x] Privacy policy in the phone app and on the website at /privacy
- [x] A parent can reply for two children in the same event (phone app and website)
- [x] Create an account and join a team with a code in the phone app
- [ ] Try the phone app signed in with a real account — waits on someone with an account signing in (no test account can be made for this backend from here)
- [ ] Publish the project so store builds reach the new operations and the website gets /privacy and the two-children fix — waits on the owner checking the upgraded web app first
- [ ] Alerts sent by the club (new event, availability request) reaching the new phone app — waits on: the Apple push key (APNS_KEY_ID, APNS_TEAM_ID, APNS_AUTH_KEY) stored in the backend, the push capability switched on in the iPhone build (expo-notifications plugin in expo/app.json, needs a paid Apple developer team), and for Android a Firebase project (google-services.json in the app, FIREBASE_SERVICE_ACCOUNT in the backend)
- [ ] Privacy policy wording — waits on the owner: the organisation's legal name, a contact address for privacy requests, and a review of the text
- [ ] Store listing and submission — needs paid Apple and Google developer accounts; Google Play also asks for a public page where people can request account deletion
