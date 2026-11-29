import '@angular/compiler';
import { SdStorageService } from '@sdcorejs/angular/services/storage';
export { Component, Injectable, ElementRef, inject } from '@angular/core';
export { bootstrapApplication } from '@angular/platform-browser';
export { SdStorageService };

const create = SdStorageService.prototype.create;
SdStorageService.prototype.create = function (...args) {
  const handle = create.apply(this, args);
  window.coreStorageCreates = (window.coreStorageCreates || 0) + 1;
  return handle;
};
