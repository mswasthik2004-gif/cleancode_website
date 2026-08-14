const sqlite3 = require('sqlite3');
const bcrypt = require('bcryptjs');
const db = new sqlite3.Database('./data/database.db');
const newPass = 'abc@123';
const newHash = bcrypt.hashSync(newPass, 10);

db.run(
  "UPDATE users SET password = ?, temp_password = ? WHERE role IN ('employee', 'team_head') OR userid LIKE 'emp_%'",
  [newHash, newPass],
  function(err) {
    if (err) console.error('Error updating employee passwords:', err);
    else console.log(`Successfully updated passwords to 'abc@123' for ${this.changes} employee user account(s).`);
  }
);
