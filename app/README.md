# Home Balance app

Στατικό app στο `/app`. Τα δεδομένα μένουν στη συσκευή (IndexedDB).

- `core.js`: οι υπολογισμοί της μεθόδου. Έλεγχος: `node app/core.test.js`
- `app.js`: οθόνες. `store.js`: αποθήκευση. `xlsx.js`: εισαγωγή από το template.
- `sw.js`: λειτουργία χωρίς σύνδεση και κείμενο ειδοποιήσεων. **Σε κάθε αλλαγή αρχείου ανέβασε το `VERSION`**, αλλιώς οι χρήστες μένουν στην παλιά έκδοση.
- `config.js`: η διεύθυνση της υπηρεσίας ειδοποιήσεων. Κενή τιμή κρύβει τις ειδοποιήσεις.

## Υπηρεσία ειδοποιήσεων (`/push-worker`)

Cloudflare Worker με βάση D1. Στέλνει κενό σήμα την ημέρα ενημέρωσης και 3 ημέρες μετά. Δεν γνωρίζει ποσά, ονόματα ή email. Έλεγχος: `cd push-worker && npm test`

Στήσιμο, μία φορά:

1. Cloudflare, Workers & Pages, Create application, GitHub, αποθετήριο `home-balance`.
2. Όνομα `homebalance-push`, root directory `push-worker`, deploy command `npx wrangler deploy`.
3. Στο πρώτο deploy δημιουργείται η βάση. Αν αποτύχει εκεί, φτιάξε βάση D1 με όνομα `homebalance-push` και βάλε το `database_id` της στο `wrangler.toml`.
4. Βάλε τη διεύθυνση `https://homebalance-push.<λογαριασμός>.workers.dev` στο `config.js`, χωρίς `/` στο τέλος.

Τα κλειδιά αποστολής δημιουργούνται μόνα τους και μένουν στη βάση. Αν σβηστεί η βάση, κάθε χρήστης πρέπει να ανοίξει ξανά τις ειδοποιήσεις.
