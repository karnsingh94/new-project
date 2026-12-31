Laddu & Habu  |  Our little island  |  New Year 2027

PRIVATE PREVIEW
Double-click index.html and open it in a current browser with WebGL 2 enabled.
The page includes the 3D scene, animations, five photos, fonts and letter. It
runs offline. The full Banjaara Mai Tera recording is embedded in the page.
Tap Walk with me, Jhula, Play tour or the speaker to start music. The same
track continues across scenes and plays to the end over the fireworks.
Use the speaker to pause, resume or replay the song.

ON A PHONE
Open the site in a recent browser with WebGL 2. If a file preview only shows
text or a blank screen, open the hosted page in your browser. You can rotate
the phone during a scene. Swipe left or right on an open photo, or tap Next
and Previous. The automatic tour scrolls long letters on small screens.
Scrolling the letter yourself pauses the tour so you can read at your pace.

Tap Jhula on the first screen to go straight to the beach swing. Swing higher
and Slow down control the motion. The automatic tour visits Jhula by the sea
for 12 seconds after the cinema. Ferris wheel ride follows the dance.

CHANGE THE SONG (OPTIONAL)
Open Personalize.html, choose your file under Your song, and check it using
the audio preview. You can also edit the photos and letter here. Click Preview
island, then tap Walk with me, Jhula or Play tour to start playback.
The speaker button pauses and resumes music. Scene changes leave it playing.
The full song can continue while the final fireworks play.
Click Back to editor, then Save index.html. Use that downloaded copy for
sharing. The editor does not overwrite your original page. Only embed music
you can share with your audience. The file includes the audio itself.

Tap Walk with me to explore one scene at a time, or use Play tour for an
automatic visit. Use the menu or dots to jump anywhere. The left and right
arrow keys navigate, and Escape closes a dialog. In the cottage, click a frame
or choose View photos. The album shows each complete picture. If your device
has reduced motion enabled, most animation stays still.

YOUR PHOTOS
The five WhatsApp JPEGs are stored in photos/ and listed in Photos.txt in
the same order as the Finder screenshot. The site and editor include copies.
The numbered sample images are only used if you clear a path.
Keep the project folder and ZIP private. Only the final index.html is
needed for hosting, and it contains all five pictures and the music.

PASTE PHOTO PATHS ON A MAC
1. Open Photos.txt in this folder. Replace the text after each = sign.
   For a picture in Downloads, just type its filename. For example

   1 = Beach day.jpg
   2 = ~/Downloads/Trip/Sea.jpg
   3 = /Users/yourname/Downloads/Eve.png
   4 = file:///Users/yourname/Downloads/Night%20sky.jpeg
   5 = photos/5.jpg

   In Finder, select a photo and press Option + Command + C to copy its path.
   You can also select all five together and replace the entire contents of
   Photos.txt with the five copied paths, one per line.
2. Save Photos.txt and double-click Update Photos.command. Open or refresh
   index.html to see the changes in the cinema, gallery and album. Reload
   Personalize.html too if you want to edit the letter.
3. The shortcut runs locally on Mac with Node.js installed. It reads only the
   specified pictures under Downloads or the photos/ folder. It embeds copies
   in index.html and Personalize.html. Keep Photos.txt private on your Mac.
   Invalid paths produce an error before either page changes. Supported images
   include JPG, PNG, WebP and HEIC when readable by macOS. To restore one sample,
   clear the text after its = sign and run the shortcut again.

CHOOSE PHOTOS IN THE BROWSER OR EDIT THE LETTER
1. Double-click Personalize.html. Choose up to five JPG, PNG or WebP files.
   Click a photo to replace it or use × to bring back the illustration.
   The cinema and cottage use the same images. Frames fit the whole photo.
   Use the album to see a larger version.
2. Review the draft written from Laddu to Habu and replace it as you like.
   The greeting and signature are added automatically.
3. Click Preview island to check your version. Return to the editor and choose
   Save index.html before closing it. The editor does not save changes between
   sessions. Keep your original photos and a copy of your letter.
4. Open the newly downloaded file to verify it. Your browser might rename it
   index (1).html if a file of that name already exists. The Love folder's
   original preview is unchanged.

PUBLISH IT YOURSELF
Create a separate empty folder. Put only your chosen, final HTML file inside
and name it index.html. Upload that folder to a new static site on your host,
or place index.html at the root of a new static site. No build step is needed.
Open the resulting HTTPS link on your phone and check the gallery and letter
before sharing the link. Keep Personalize.html and your source files local.

The editor processes pictures on your device and embeds JPEG copies (up to
1600 pixels on the long side) in the saved page. Anyone with access to that
file can read the letter and save its photos. If you want a private website,
enable access restrictions on your host. A public link can be forwarded.

OPTIONAL SOURCE EDITING
The build embeds src/song.m4a. Remove that file before rebuilding for a silent version.
src/main.js contains the scenes, characters, camera and chapter timing.
src/page.html and src/style.css define the interface. src/letter.txt holds
the default message. src/editor.html contains the offline editor template.
The site uses Three.js and Nunito. Their licenses are in src/vendor.

To rebuild after changing the source, use Node.js and npm from this folder.
Back up any customized index.html first. Rebuilding regenerates index.html,
dist/index.html and Personalize.html from the source and Photos.txt.

    npm install
    npm run build
