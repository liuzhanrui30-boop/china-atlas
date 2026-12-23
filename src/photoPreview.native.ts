import * as Picker from 'expo-image-picker';
import {ImageManipulator,SaveFormat} from 'expo-image-manipulator';
import {File,Paths} from 'expo-file-system';

// No camera, microphone, album indexing, remote URIs or automatic upload.
export async function chooseSign():Promise<string|undefined>{
  const result=await Picker.launchImageLibraryAsync({
    mediaTypes:['images'],legacy:false,allowsEditing:false,allowsMultipleSelection:false,
    quality:1,exif:false,base64:false,
  });
  if(result.canceled)return;
  const photo=result.assets[0];
  if(!photo||!/^file:\/\//.test(photo.uri)||(photo.fileSize??0)>14*1024*1024)throw Error('photo');
  const {width,height}=photo;
  if(Math.min(width,height)<24||width*height>60000000)throw Error('photo');
  for(const [edge,compress] of [[1440,.83],[1220,.72],[980,.6]] as const){
    const scale=Math.min(1,edge/Math.max(width,height));
    if(Math.min(width,height)*scale<24)throw Error('photo');
    const context=ImageManipulator.manipulate(photo.uri);
    try{
      context.resize({width:Math.round(width*scale),height:Math.round(height*scale)});
      const image=await context.renderAsync();
      try{
        const copy=await image.saveAsync({format:SaveFormat.JPEG,compress,base64:true});
        // Only the temporary file produced by this transformation is ours.
        if(copy.uri!==photo.uri&&copy.uri.startsWith(Paths.cache.uri.replace(/\/$/,'')+'/')){
          try{new File(copy.uri).delete()}catch{/* The OS can evict its cache. */}
        }
        if(copy.base64?.startsWith('/9j/')&&copy.base64.length<=600000)return copy.base64;
      }finally{image.release()}
    }finally{context.release()}
  }
  throw Error('photo');
}
