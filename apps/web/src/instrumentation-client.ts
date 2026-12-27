/*
 * Copyright (C) 2026 BeastHost UG (haftungsbeschränkt)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { dataCollection, errorsOnly } from "@/lib/sentry.ts";

declare global {
  interface Window {
    hasLoggedCustomMessage: boolean;
  }
}

window.hasLoggedCustomMessage = false;

if (!window.hasLoggedCustomMessage) {
  console.log(
    `%c      ////\\\\\\\\                                                  
      |      |                                                  
     @  O  O  @                                                 
      |  ~   |         \\__                                      
       \\ -- /          |\\ |                                     
     ___|  |___        | \\|                                     
    /          \\      /|__|                                     
   /            \\    / /                                        
  /  /| .  . |\\  \\  / /                                         
 /  / |      | \\  \\/ /                                          
<  <  |      |  \\\\  /                                           
 \\  \\ |  .   |   \\_/                                            
  \\  \\|______|                                                  
    \\_|______|                                                  
      |      |             Please don't steal my code!          
      |  |   |                                 -J               
      |  |   |                                                  
      |__|___|                                                  
      |  |  |                                                   
      (  (  |                                                   
      |  |  |                                                   
      |  |  |                                                   
     _|  |  |                                                   
 cccC_Cccc___)                                                  

 If you would like to report a security vulnerability,
 please send an email to support@virtbase.com.`,
    "background: #000; color: #fff",
  );

  window.hasLoggedCustomMessage = true;
}

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  const Sentry = await import("@sentry/nextjs");

  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    dataCollection,
    // The feedback integration is added by `feedback-button.tsx`, once the
    // button is on screen.
    integrations: errorsOnly,
  });
}
