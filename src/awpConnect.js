import express from 'express';

import connectToDatabase from './DAL/sqlBase.js';

export default class AwpConnect{


    constructor(){
        //this.express = require('express');
        this.express = express();
        this.port = process.env.PORT || 3000;
        this.Initialize();
    }

    Initialize(){

    connectToDatabase();
    // Define a route
    this.express.get('/', (req, res) => {
        res.send('Welcome to the Express.js Tutorial');
    });
    
    // Start the server
        this.express.listen(this.port, () => {
            console.log('Server is running on http://localhost:' + this.port);
        });
    }; 


    
}