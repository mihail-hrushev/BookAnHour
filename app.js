import AwpConnect from "./src/awpConnect.js";

const awpConnect = new AwpConnect();
awpConnect.express.listen(awpConnect.port, '0.0.0.0', () => {
                                    //log('Server is listening on port' + awpConnect.port);
                                    console.log('Server is listening on port' + awpConnect.port);
                                 });