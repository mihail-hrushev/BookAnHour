import express from 'express';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'url';

import connectToDatabase from './DAL/database.js';
import userRouter from './Routers/userRouter.js';
import bookingRouter from './Routers/bookingRouter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default class AwpConnect{


    constructor(){
        //this.express = require('express');
        this.express = express();
        this.port = process.env.PORT || 3000;
        this.Initialize();
    }

    Initialize(){

    connectToDatabase();

    if (!process.env.JWT_SECRET) {
        console.warn('JWT_SECRET is not set; user auth tokens cannot be signed/verified.');
    }

    // CSP is disabled: login.html, users.html and approvals.html rely on inline <script> blocks
    // (and a couple of inline style="..." attributes) that the default policy would block.
    // Revisit once those pages are split into external style/script files like index.html.
    this.express.use(helmet({ contentSecurityPolicy: false }));

    this.express.use(express.json());

    // Serve static files from the client folder (index.html at localhost:port)
    this.express.use(express.static(path.join(__dirname, '..', 'client')));

    this.express.use('/api/user', userRouter);
    this.express.use('/api/booking', bookingRouter);

    // Generic error handler - keeps DB/driver errors (and their stack traces) from leaking to clients.
    this.express.use((err, req, res, next) => {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    });
    };


    
}