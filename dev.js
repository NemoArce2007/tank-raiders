// Local-only server for development and multiple browser tabs.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {attach}=require('./src/hub');
const server=http.createServer((req,res)=>{
  if(req.url.split('?')[0]!=='/'){res.writeHead(404);res.end();return}
  fs.readFile(path.join(__dirname,'dist','index.html'),(err,data)=>{
    res.writeHead(err?500:200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    res.end(err?'Run python src/build.py --web first':data);
  });
});
attach(server);
server.listen(Number(process.env.PORT)||8745,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
