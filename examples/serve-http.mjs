import {createHttpServer} from "../http/server.mjs";
import {timingSafeEqual} from "node:crypto";

const token = process.env.FORMA_HTTP_TOKEN;
if (!token || !/^[A-Za-z0-9._~-]{16,256}$/.test(token))
  throw Error("set FORMA_HTTP_TOKEN to a random URL-safe token of 16..256 characters");
delete process.env.FORMA_HTTP_TOKEN;
const expected = Buffer.from(`Bearer ${token}`);
const server = createHttpServer({
  executable:process.argv[2],
  authorize({authorization}) {
    const supplied = Buffer.from(authorization??"");
    return supplied.length === expected.length && timingSafeEqual(supplied,expected)
      ? ["Users.find","Users.save"] : null;
  }
});
server.listen(Number(process.argv[3]??0),"127.0.0.1",()=>{
  console.log(`http://127.0.0.1:${server.address().port}`);
});
