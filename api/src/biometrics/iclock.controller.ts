import { Body, Controller, Get, Header, HttpCode, Post, Query } from "@nestjs/common";
import { IclockService } from "./iclock.service.js";

const TEXT = "text/plain; charset=utf-8";

@Controller("iclock")
export class IclockController {
  constructor(private readonly iclock: IclockService) {}

  @Get("cdata")
  @Header("Content-Type", TEXT)
  handshake(@Query("SN") serial?: string, @Query("key") key?: string) {
    if (!this.iclock.tokenOk(key)) return "OK";
    return this.iclock.handshake(serial);
  }

  @Post("cdata")
  @HttpCode(200)
  @Header("Content-Type", TEXT)
  cdata(
    @Query("SN") serial: string | undefined,
    @Query("key") key: string | undefined,
    @Body() body: string
  ) {
    if (!this.iclock.tokenOk(key)) return "OK";
    return this.iclock.record(serial, typeof body === "string" ? body : "");
  }

  @Get("getrequest")
  @Header("Content-Type", TEXT)
  getrequest() {
    return "OK";
  }

  @Post("devicecmd")
  @HttpCode(200)
  @Header("Content-Type", TEXT)
  devicecmd() {
    return "OK";
  }
}
