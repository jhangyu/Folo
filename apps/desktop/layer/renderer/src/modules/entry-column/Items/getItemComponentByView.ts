import { FeedViewType } from "@follow/constants"

import { AllItem } from "./all-item"
import { ArticleItem } from "./article-item"
import { AudioItem } from "./audio-item"
import { CardItem } from "./card-item"
import { ListViewItem } from "./list-view-item"
import { NotificationItem } from "./notification-item"
import { PictureItem } from "./picture-item"
import { SocialMediaItem } from "./social-media-item"
import { VideoItem } from "./video-item"

const ItemMap = {
  [FeedViewType.All]: AllItem,
  [FeedViewType.Articles]: ArticleItem,
  [FeedViewType.SocialMedia]: SocialMediaItem,
  [FeedViewType.Pictures]: PictureItem,
  [FeedViewType.Videos]: VideoItem,
  [FeedViewType.Audios]: AudioItem,
  [FeedViewType.Notifications]: NotificationItem,
  [FeedViewType.List]: ListViewItem,
  [FeedViewType.Card]: CardItem,
}
export const getItemComponentByView = (view: FeedViewType) => {
  return ItemMap[view] || ArticleItem
}
