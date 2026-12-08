const net=require('node:net');
const connect=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){
  const options=Array.isArray(args[0])?args[0][0]:net._normalizeArgs(args)[0];
  if(options.host!=='127.0.0.1'||Number(options.port)!==5432){const error=new Error('Hosted demo permits only its loopback database');error.code='DEMO_OUTBOUND_BLOCKED';throw error;}
  return connect.apply(this,args);
};
