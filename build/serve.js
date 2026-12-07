const http=require("http"),fs=require("fs"),path=require("path");
const root=process.argv[2], port=+process.argv[3];
const types={".html":"text/html; charset=utf-8",".json":"application/json",".js":"text/javascript",".css":"text/css"};
http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split("?")[0]);if(p.endsWith("/"))p+="index.html";const f=path.join(root,p);
if(!f.startsWith(root)){r.writeHead(403);return r.end();}
fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);return r.end("not found");}r.writeHead(200,{"Content-Type":types[path.extname(f)]||"application/octet-stream","Cache-Control":"no-store"});r.end(b);});
}).listen(port,"127.0.0.1",()=>console.log("listening "+port));
