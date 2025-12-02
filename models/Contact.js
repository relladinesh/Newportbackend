const mongoose = require('mongoose');

const ContactSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 200 },
  email: { type: String, required: true, trim: true, maxlength: 200 },
  subject: { type: String, trim: true, maxlength: 500, default: '' },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  createdAt: { type: Date, default: () => new Date() },
});

// Prevent model overwrite across nodemon restarts
module.exports = mongoose.models?.Contact || mongoose.model('Contact', ContactSchema);