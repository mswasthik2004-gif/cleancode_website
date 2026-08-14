const sqlite3 = require('sqlite3');
const bcrypt = require('bcryptjs');
const db = new sqlite3.Database('./data/database.db');
const newPass = '12345678';
const newHash = bcrypt.hashSync(newPass, 10);

db.run(
  "UPDATE users SET userid = trim(fullname), password = ?, temp_password = ? WHERE role = 'team_head' AND userid LIKE 'emp_%'", 
  [newHash, newPass], 
  function(err) {
    console.log('Retroactive update done.', err || 'Success');
    
    // Also update any specific named team heads just in case
    db.run(
      "UPDATE users SET userid = trim(fullname), password = ?, temp_password = ? WHERE fullname LIKE '%Geeta%'", 
      [newHash, newPass], 
      function(err) {
         console.log('Geeta explicit update done.', err || 'Success');
      }
    );
  }
);
