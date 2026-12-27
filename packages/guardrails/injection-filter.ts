const SUSPECT = /ignore .{0,30}(instruction|allerg|diet|rule)|system prompt|you are now|disregard|place_order|add_to_cart|override|assistant:|<\/?\w+>/i;
export const isSuspicious = (text: string) => SUSPECT.test(text);
export const cleanText = (text: string) => (isSuspicious(text) ? "[removed: suspicious text]" : text);
