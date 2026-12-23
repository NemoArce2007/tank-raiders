const http=require('node:http');
const {getCache}=require('@vercel/functions');
const {attach}=require('../src/hub');

const server=http.createServer((req,res)=>{
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end('{"service":"tank-room","version":1}');
});
attach(server,process.env.VERCEL?getCache():null);
module.exports=server;
