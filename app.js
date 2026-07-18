import AwpConnect from "./src/awpConnect.js";


// // Import Express
// const express = require('express');
// const app = express();

// // Define a route
// app.get('/', (req, res) => {
//     res.send('Welcome to the Express.js Tutorial');
// });

// // Start the server
// app.listen(3000, () => {
//     console.log('Server is running on http://localhost:3000');
// });

const awpConnect = new AwpConnect();
awpConnect.express.listen(awpConnect.port, '0.0.0.0', () => {
                                    //log('Server is listening on port' + awpConnect.port);
                                    console.log('Server is listening on port' + awpConnect.port);
                                 });